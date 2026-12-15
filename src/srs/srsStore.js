// Persistent SRS store (per quiz set) + global UI preferences.
// Uses read-modify-write on every mutation so multiple tabs do not clobber each other.

import {
    DEFAULT_SRS_CONFIG,
    getEffectiveToday,
    resolveCardState,
} from "./srs.js";

const PREFS_STORAGE_KEY = "drill_srs_prefs";
const MAX_LOG_ENTRIES = 1000;
const MAX_UNDO_STACK = 20;

const DEFAULT_PREFS = Object.freeze({
    ratingStyle: "anki", // "anki" (4-button intervals) | "swipe" (2-way Know / Don't know + swipe)
    showChoices: false, // false = pure question front; true = show MCQ choices on front
});

function getSrsStorageKey() {
    const base =
        window.QUIZ_STORAGE_KEY ||
        `vba_kviz_answers_${window.QUIZ_SET_ID || "default"}`;
    return `${base}_srs`;
}

function createEmptyStore(now = Date.now()) {
    return {
        v: 1,
        cards: {},
        today: getEffectiveToday(null, now, DEFAULT_SRS_CONFIG),
        log: [],
        lastUndo: null,
        subset: null,
    };
}

function loadSrsStore(now = Date.now()) {
    try {
        const raw = localStorage.getItem(getSrsStorageKey());
        if (!raw) return createEmptyStore(now);
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || parsed.v !== 1) {
            return createEmptyStore(now);
        }
        const rawSub = parsed.subset;
        const subset =
            rawSub &&
            typeof rawSub === "object" &&
            Array.isArray(rawSub.cardIds) &&
            typeof rawSub.limit === "number" &&
            rawSub.limit > 0
                ? {
                      limit: Math.floor(rawSub.limit),
                      cardIds: rawSub.cardIds.map(String),
                      sectionKey: String(rawSub.sectionKey || ""),
                      newDoneAtShuffle:
                          typeof rawSub.newDoneAtShuffle === "number"
                              ? rawSub.newDoneAtShuffle
                              : 0,
                      shuffleDay:
                          typeof rawSub.shuffleDay === "number"
                              ? rawSub.shuffleDay
                              : null,
                  }
                : null;
        return {
            v: 1,
            cards: parsed.cards && typeof parsed.cards === "object" ? parsed.cards : {},
            today: getEffectiveToday(parsed.today, now, DEFAULT_SRS_CONFIG),
            log: Array.isArray(parsed.log) ? parsed.log : [],
            lastUndo: parsed.lastUndo || null,
            subset,
        };
    } catch (e) {
        return createEmptyStore(now);
    }
}

function saveSrsSubset(subset, now = Date.now()) {
    const store = loadSrsStore(now);
    store.subset = subset || null;
    saveSrsStore(store);
    return store;
}

function saveSrsStore(store) {
    try {
        localStorage.setItem(getSrsStorageKey(), JSON.stringify(store));
    } catch (e) {}
}

function loadSrsPrefs() {
    try {
        const raw = localStorage.getItem(PREFS_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_PREFS };
        const parsed = JSON.parse(raw);
        return {
            ratingStyle: parsed?.ratingStyle === "swipe" ? "swipe" : "anki",
            showChoices: Boolean(parsed?.showChoices),
        };
    } catch (e) {
        return { ...DEFAULT_PREFS };
    }
}

function saveSrsPrefs(partial) {
    const next = { ...loadSrsPrefs(), ...(partial || {}) };
    try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch (e) {}
    return next;
}

// In-memory multi-level undo stack (last entry is also persisted in store.lastUndo).
const undoStack = [];

function clearUndoStack() {
    undoStack.length = 0;
}

function getUndoDepth(store = null) {
    if (undoStack.length > 0) return undoStack.length;
    const current = store || loadSrsStore();
    return current.lastUndo ? 1 : 0;
}

/**
 * Applies a precomputed rating outcome to storage via read-modify-write,
 * updates today counters, appends a review log entry, and records an undo snapshot.
 */
function commitCardRating({ cardId, fp, rating, outcome, wasNew }, now = Date.now()) {
    const store = loadSrsStore(now);
    const prevCard = store.cards[cardId] ? { ...store.cards[cardId] } : null;
    const prevToday = { ...store.today };

    const undoEntry = {
        cardId,
        prevCard,
        prevToday,
        rating,
        at: now,
    };

    const nextCard = {
        ...outcome.card,
        id: String(cardId),
        fp: fp || outcome.card.fp || "",
    };

    store.cards[cardId] = nextCard;
    store.today = {
        ...store.today,
        newDone: store.today.newDone + (wasNew ? 1 : 0),
        reviewsDone: store.today.reviewsDone + 1,
        againCount: store.today.againCount + (rating === "again" ? 1 : 0),
    };
    store.log.push({
        id: cardId,
        r: rating,
        at: now,
        s: nextCard.s,
        ivl: nextCard.ivl,
    });
    if (store.log.length > MAX_LOG_ENTRIES) {
        store.log = store.log.slice(store.log.length - MAX_LOG_ENTRIES);
    }
    store.lastUndo = undoEntry;

    undoStack.push(undoEntry);
    if (undoStack.length > MAX_UNDO_STACK) {
        undoStack.shift();
    }

    saveSrsStore(store);
    return { store, undoEntry };
}

function undoLastCardRating(now = Date.now()) {
    const store = loadSrsStore(now);
    const entry = undoStack.pop() || store.lastUndo;
    if (!entry) return null;

    if (entry.prevCard) {
        store.cards[entry.cardId] = { ...entry.prevCard };
    } else {
        delete store.cards[entry.cardId];
    }

    if (entry.prevToday && entry.prevToday.day === store.today.day) {
        store.today = { ...entry.prevToday };
    }

    if (store.log.length > 0 && store.log[store.log.length - 1].id === entry.cardId) {
        store.log.pop();
    }

    store.lastUndo = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
    saveSrsStore(store);
    return { store, undone: entry };
}

function addExtraNewCardsToday(count = 10, now = Date.now()) {
    const store = loadSrsStore(now);
    store.today = {
        ...store.today,
        extraNew: (store.today.extraNew || 0) + count,
    };
    saveSrsStore(store);
    return store;
}

/**
 * Reconciles fingerprints for the given deck items and persists resets if any
 * question content changed beneath an existing ID.
 */
function reconcileDeckFingerprints(deckItems, now = Date.now()) {
    const store = loadSrsStore(now);
    let resetCount = 0;
    for (const item of deckItems) {
        const { card, wasReset } = resolveCardState(
            item.id,
            item.fp,
            store.cards,
            DEFAULT_SRS_CONFIG,
        );
        if (wasReset) {
            delete store.cards[item.id];
            resetCount += 1;
            console.info(`[SRS] Content changed for card "${item.id}"; reset to new.`);
        } else if (store.cards[item.id] && !store.cards[item.id].fp && card.fp) {
            store.cards[item.id].fp = card.fp;
        }
    }
    if (resetCount > 0) {
        saveSrsStore(store);
    }
    return { store, resetCount };
}

function getSrsSnapshotRaw() {
    try {
        return localStorage.getItem(getSrsStorageKey());
    } catch (e) {
        return null;
    }
}

function restoreSrsSnapshotRaw(raw) {
    try {
        if (raw === null) {
            localStorage.removeItem(getSrsStorageKey());
        } else {
            localStorage.setItem(getSrsStorageKey(), raw);
        }
    } catch (e) {}
    clearUndoStack();
}

function resetSrsStore(sectionCardIds = null, now = Date.now()) {
    const snapshot = getSrsSnapshotRaw();
    if (!sectionCardIds) {
        try {
            localStorage.removeItem(getSrsStorageKey());
        } catch (e) {}
        clearUndoStack();
        return snapshot;
    }
    const store = loadSrsStore(now);
    for (const id of sectionCardIds) {
        delete store.cards[id];
    }
    store.lastUndo = null;
    clearUndoStack();
    saveSrsStore(store);
    return snapshot;
}

export {
    PREFS_STORAGE_KEY,
    DEFAULT_PREFS,
    getSrsStorageKey,
    createEmptyStore,
    loadSrsStore,
    saveSrsStore,
    saveSrsSubset,
    loadSrsPrefs,
    saveSrsPrefs,
    clearUndoStack,
    getUndoDepth,
    commitCardRating,
    undoLastCardRating,
    addExtraNewCardsToday,
    reconcileDeckFingerprints,
    getSrsSnapshotRaw,
    restoreSrsSnapshotRaw,
    resetSrsStore,
};
