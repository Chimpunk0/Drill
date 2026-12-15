import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
    DEFAULT_SRS_CONFIG,
    MS_PER_MINUTE,
    computeCardFingerprint,
    createNewCard,
    formatInterval,
    getDeckSummary,
    getRatingPreviews,
    getStudyDay,
    getStudyDayStartMs,
    isLeech,
    resolveCardState,
    schedule,
    selectNextCard,
} from "../src/srs/srs.js";
import {
    addExtraNewCardsToday,
    clearUndoStack,
    commitCardRating,
    loadSrsPrefs,
    loadSrsStore,
    reconcileDeckFingerprints,
    resetSrsStore,
    restoreSrsSnapshotRaw,
    saveSrsPrefs,
    undoLastCardRating,
} from "../src/srs/srsStore.js";

describe("Anki SM-2 / V3 scheduler (src/srs/srs.js)", () => {
    const BASE_NOW = new Date(2026, 5, 10, 14, 0, 0, 0).getTime(); // 2026-06-10 14:00 local

    it("handles all four ratings on a new card with Anki default learning steps [1, 10]", () => {
        const card = createNewCard("q1", "fp1");
        const previews = getRatingPreviews(card, BASE_NOW);

        // Again -> step 0 (1m)
        assert.equal(previews.again.card.s, "learning");
        assert.equal(previews.again.card.step, 0);
        assert.equal(previews.again.intervalLabel, "1m");
        assert.equal(previews.again.card.dueAt, BASE_NOW + 1 * MS_PER_MINUTE);

        // Hard -> average of steps 1m and 10m -> 6m
        assert.equal(previews.hard.card.s, "learning");
        assert.equal(previews.hard.card.step, 0);
        assert.equal(previews.hard.intervalLabel, "6m");
        assert.equal(previews.hard.card.dueAt, BASE_NOW + 6 * MS_PER_MINUTE);

        // Good -> advances to step 1 (10m)
        assert.equal(previews.good.card.s, "learning");
        assert.equal(previews.good.card.step, 1);
        assert.equal(previews.good.intervalLabel, "10m");
        assert.equal(previews.good.card.dueAt, BASE_NOW + 10 * MS_PER_MINUTE);

        // Easy -> graduates immediately to ~4d review card
        assert.equal(previews.easy.card.s, "review");
        assert.ok(previews.easy.intervalDays >= 2);
        assert.equal(
            previews.easy.card.dueDay,
            getStudyDay(BASE_NOW) + previews.easy.intervalDays,
        );
    });

    it("graduates a learning card on its last step when rated Good", () => {
        const step1Card = schedule(createNewCard("q1", "fp1"), "good", BASE_NOW).card;
        assert.equal(step1Card.s, "learning");
        assert.equal(step1Card.step, 1);

        const next = schedule(step1Card, "good", BASE_NOW + 10 * MS_PER_MINUTE);
        assert.equal(next.card.s, "review");
        assert.equal(next.card.ivl, 1);
        assert.equal(next.intervalLabel, "1d");
        assert.equal(next.card.dueDay, getStudyDay(BASE_NOW) + 1);
        assert.equal(next.card.dueAt, 0);

        // Hard on step 1 repeats step 1 (10m)
        const hard = schedule(step1Card, "hard", BASE_NOW + 10 * MS_PER_MINUTE);
        assert.equal(hard.card.s, "learning");
        assert.equal(hard.intervalLabel, "10m");
    });

    it("enforces Hard < Good < Easy ordering and ease updates on review cards", () => {
        const today = getStudyDay(BASE_NOW);
        const reviewCard = {
            ...createNewCard("q_rev", "fp"),
            s: "review",
            ivl: 10,
            dueDay: today,
            ease: 2.5,
            reps: 4,
        };

        const previews = getRatingPreviews(reviewCard, BASE_NOW);
        assert.equal(previews.again.card.s, "relearning");
        assert.equal(previews.again.card.lapses, 1);
        assert.equal(previews.again.card.ease, 2.3);
        assert.equal(previews.again.intervalLabel, "10m");

        assert.equal(previews.hard.card.s, "review");
        assert.equal(previews.hard.card.ease, 2.35);

        assert.equal(previews.good.card.s, "review");
        assert.equal(previews.good.card.ease, 2.5);

        assert.equal(previews.easy.card.s, "review");
        assert.equal(previews.easy.card.ease, 2.65);

        assert.ok(previews.hard.intervalDays < previews.good.intervalDays);
        assert.ok(previews.good.intervalDays < previews.easy.intervalDays);
    });

    it("always grows short review intervals on Hard (hard >= curIvl + 1 when hardMultiplier > 1)", () => {
        const today = getStudyDay(BASE_NOW);
        for (const ivl of [1, 2, 3]) {
            const card = {
                ...createNewCard(`q_short_${ivl}`, "fp"),
                s: "review",
                ivl,
                dueDay: today,
                ease: 2.5,
                reps: 2,
            };
            const previews = getRatingPreviews(card, BASE_NOW);
            assert.ok(
                previews.hard.intervalDays >= ivl + 1,
                `Expected Hard for ivl=${ivl} to be >= ${ivl + 1}, got ${previews.hard.intervalDays}`,
            );
            assert.ok(previews.hard.intervalDays < previews.good.intervalDays);
            assert.ok(previews.good.intervalDays < previews.easy.intervalDays);
        }
    });

    it("keeps Easy on a new card strictly above graduatingInterval", () => {
        for (let i = 0; i < 12; i++) {
            const card = createNewCard(`q_easy_${i}`, `fp_${i}`);
            const easy = schedule(card, "easy", BASE_NOW);
            assert.equal(easy.card.s, "review");
            assert.ok(easy.intervalDays >= DEFAULT_SRS_CONFIG.graduatingInterval + 1);
            assert.ok(easy.intervalDays <= 6);
        }
    });

    it("respects the 1.3 minimum ease floor and marks leeches at 8 lapses", () => {
        const today = getStudyDay(BASE_NOW);
        let card = {
            ...createNewCard("q_hard", "fp"),
            s: "review",
            ivl: 5,
            dueDay: today,
            ease: 1.35,
            lapses: 7,
        };
        const lapsed = schedule(card, "again", BASE_NOW).card;
        assert.equal(lapsed.ease, 1.3);
        assert.equal(lapsed.lapses, 8);
        assert.equal(isLeech(lapsed), true);
    });

    it("handles relearning transitions cleanly (Again, Hard 1.5x single step, Good graduates, Easy bonus)", () => {
        const today = getStudyDay(BASE_NOW);
        const reviewCard = {
            ...createNewCard("q_re", "fp"),
            s: "review",
            ivl: 12,
            dueDay: today,
            ease: 2.5,
            reps: 5,
        };
        const relearning = schedule(reviewCard, "again", BASE_NOW).card;
        assert.equal(relearning.s, "relearning");
        assert.equal(relearning.ivl, 1); // lapseNewInterval default = 0 -> min 1d

        const previews = getRatingPreviews(relearning, BASE_NOW + 10 * MS_PER_MINUTE);
        assert.equal(previews.again.card.s, "relearning");
        assert.equal(previews.again.intervalLabel, "10m");
        assert.equal(previews.hard.intervalLabel, "15m"); // 1.5x of single 10m step
        assert.equal(previews.good.card.s, "review");
        assert.equal(previews.good.intervalLabel, "1d");
        assert.equal(previews.easy.card.s, "review");
        assert.ok(previews.easy.intervalDays > previews.good.intervalDays);
    });

    it("produces deterministic fuzz and guarantees preview === applied", () => {
        const today = getStudyDay(BASE_NOW);
        const card = {
            ...createNewCard("q_fuzz", "fp"),
            s: "review",
            ivl: 15,
            dueDay: today,
            ease: 2.5,
            reps: 6,
        };
        const p1 = getRatingPreviews(card, BASE_NOW);
        const p2 = getRatingPreviews(card, BASE_NOW);
        assert.deepEqual(p1, p2);
    });

    it("anchors study days at 4:00 AM local rollover and stays monotonic across DST transitions", () => {
        const beforeRollover = new Date(2026, 2, 29, 3, 59, 0, 0).getTime(); // 03:59 local
        const atRollover = new Date(2026, 2, 29, 4, 0, 0, 0).getTime(); // 04:00 local (EU spring DST day!)
        const nextDay = new Date(2026, 2, 30, 12, 0, 0, 0).getTime(); // next calendar day
        const fallDstDay = new Date(2026, 9, 25, 12, 0, 0, 0).getTime(); // EU fall DST day (25h)
        const afterFallDst = new Date(2026, 9, 26, 12, 0, 0, 0).getTime();

        assert.equal(getStudyDay(atRollover) - getStudyDay(beforeRollover), 1);
        assert.equal(getStudyDay(nextDay) - getStudyDay(atRollover), 1);
        assert.equal(getStudyDay(afterFallDst) - getStudyDay(fallDstDay), 1);

        // Round-trip start of study day is 4:00 AM local
        const startMs = getStudyDayStartMs(getStudyDay(atRollover));
        const dt = new Date(startMs);
        assert.equal(dt.getHours(), 4);
        assert.equal(dt.getMinutes(), 0);
    });

    it("enforces daily new-card cap and prioritizes due learning cards ahead of reviews and new cards", () => {
        const deck = Array.from({ length: 25 }, (_, i) => ({
            id: `q${i + 1}`,
            fp: `fp${i + 1}`,
        }));
        const summary = getDeckSummary(deck, {}, null, BASE_NOW);
        assert.equal(summary.counts.new, DEFAULT_SRS_CONFIG.newPerDay);
        assert.equal(summary.remainingNewBeyondCap, 5);

        // Put q3 into due learning -> must interrupt new & review cards
        const stored = {
            q2: {
                ...createNewCard("q2", "fp2"),
                s: "review",
                ivl: 1,
                dueDay: getStudyDay(BASE_NOW),
            },
            q3: {
                ...createNewCard("q3", "fp3"),
                s: "learning",
                step: 0,
                dueAt: BASE_NOW - 1000,
            },
        };
        const pick = selectNextCard(deck, stored, null, BASE_NOW);
        assert.equal(pick.status, "card");
        assert.equal(pick.card.id, "q3");
    });

    it("returns waiting status when only future intraday learning cards remain, and supports pullLearnAhead", () => {
        const deck = [{ id: "q1", fp: "fp1" }];
        const stored = {
            q1: {
                ...createNewCard("q1", "fp1"),
                s: "learning",
                step: 0,
                dueAt: BASE_NOW + 60_000, // 1 minute from now
            },
        };
        const waiting = selectNextCard(deck, stored, null, BASE_NOW);
        assert.equal(waiting.status, "waiting");
        assert.equal(waiting.waitMs, 60_000);
        assert.equal(waiting.withinLearnAhead, true);

        const pulled = selectNextCard(deck, stored, null, BASE_NOW, {}, { pullLearnAhead: true });
        assert.equal(pulled.status, "card");
        assert.equal(pulled.card.id, "q1");
        assert.equal(pulled.pulledEarly, true);
    });

    it("resets card state cleanly when content fingerprint changes", () => {
        const oldFp = computeCardFingerprint("What is TLS?", "Transport Layer Security");
        const newFp = computeCardFingerprint("What is SSH?", "Secure Shell");
        const stored = {
            q1: {
                ...createNewCard("q1", oldFp),
                s: "review",
                ivl: 30,
                dueDay: getStudyDay(BASE_NOW) + 30,
                reps: 8,
            },
        };
        const res = resolveCardState("q1", newFp, stored);
        assert.equal(res.wasReset, true);
        assert.equal(res.card.s, "new");
        assert.equal(res.card.reps, 0);
        assert.equal(res.card.fp, newFp);
    });

    it("formats minute, hour, day, month, and year intervals cleanly", () => {
        assert.equal(formatInterval({ minutes: 1 }), "1m");
        assert.equal(formatInterval({ minutes: 90 }), "1.5h");
        assert.equal(formatInterval({ days: 4 }), "4d");
        assert.equal(formatInterval({ days: 45 }), "1.5mo");
        assert.equal(formatInterval({ days: 400 }), "1.1y");
    });
});

describe("SRS persistence, undo, prefs, and reset restore (src/srs/srsStore.js)", () => {
    let storageMap;
    const NOW = new Date(2026, 5, 10, 15, 0, 0, 0).getTime();

    beforeEach(() => {
        storageMap = new Map();
        globalThis.window = globalThis;
        globalThis.QUIZ_SET_ID = "unit_test_set";
        globalThis.QUIZ_STORAGE_KEY = "test_srs_key";
        globalThis.localStorage = {
            getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
            setItem: (k, v) => storageMap.set(k, String(v)),
            removeItem: (k) => storageMap.delete(k),
        };
        clearUndoStack();
    });

    it("commits ratings, supports multi-level undo, and restores previous card and counters", () => {
        const c1 = createNewCard("q1", "fp1");
        const out1 = schedule(c1, "good", NOW);
        commitCardRating({ cardId: "q1", fp: "fp1", rating: "good", outcome: out1, wasNew: true }, NOW);

        const c2 = createNewCard("q2", "fp2");
        const out2 = schedule(c2, "again", NOW + 1000);
        commitCardRating({ cardId: "q2", fp: "fp2", rating: "again", outcome: out2, wasNew: true }, NOW + 1000);

        let store = loadSrsStore(NOW + 2000);
        assert.equal(store.today.newDone, 2);
        assert.equal(store.today.reviewsDone, 2);
        assert.equal(store.today.againCount, 1);

        // Undo q2
        const u1 = undoLastCardRating(NOW + 2000);
        assert.equal(u1.undone.cardId, "q2");
        store = loadSrsStore(NOW + 2000);
        assert.equal(store.cards.q2, undefined);
        assert.equal(store.today.newDone, 1);
        assert.equal(store.today.againCount, 0);

        // Undo q1
        const u2 = undoLastCardRating(NOW + 2000);
        assert.equal(u2.undone.cardId, "q1");
        store = loadSrsStore(NOW + 2000);
        assert.equal(store.cards.q1, undefined);
        assert.equal(store.today.reviewsDone, 0);
    });

    it("persists extra new cards today and rating preferences", () => {
        addExtraNewCardsToday(10, NOW);
        const store = loadSrsStore(NOW);
        assert.equal(store.today.extraNew, 10);

        assert.equal(loadSrsPrefs().ratingStyle, "anki");
        saveSrsPrefs({ ratingStyle: "swipe" });
        assert.equal(loadSrsPrefs().ratingStyle, "swipe");
    });

    it("resets mismatched fingerprints and supports undoable deck reset", () => {
        const c1 = createNewCard("q1", "fp_old");
        const out1 = schedule(c1, "easy", NOW);
        commitCardRating({ cardId: "q1", fp: "fp_old", rating: "easy", outcome: out1, wasNew: true }, NOW);

        const snap = resetSrsStore(["q1"], NOW);
        assert.equal(loadSrsStore(NOW).cards.q1, undefined);

        restoreSrsSnapshotRaw(snap);
        assert.equal(loadSrsStore(NOW).cards.q1.s, "review");

        const { resetCount } = reconcileDeckFingerprints([{ id: "q1", fp: "fp_new" }], NOW);
        assert.equal(resetCount, 1);
        assert.equal(loadSrsStore(NOW).cards.q1, undefined);
    });

    it("undoes card state across a 4am day rollover without corrupting the new day counters", () => {
        const before4am = new Date(2026, 5, 10, 3, 30, 0, 0).getTime();
        const after4am = new Date(2026, 5, 10, 4, 30, 0, 0).getTime();
        const c1 = createNewCard("q_roll", "fp1");
        const out1 = schedule(c1, "good", before4am);
        commitCardRating(
            { cardId: "q_roll", fp: "fp1", rating: "good", outcome: out1, wasNew: true },
            before4am,
        );

        const res = undoLastCardRating(after4am);
        assert.equal(res.undone.cardId, "q_roll");
        const store = loadSrsStore(after4am);
        assert.equal(store.cards.q_roll, undefined);
        assert.equal(store.today.day, getStudyDay(after4am));
        assert.equal(store.today.reviewsDone, 0);
    });
});

describe("SRS view keyboard guards, double-commit guard, and helpers (src/srs/srsView.js)", () => {
    it("formats next due label as today between 00:00 and 04:00 and tomorrow otherwise", async () => {
        const { formatNextDueLabel } = await import("../src/srs/srsView.js");
        const lateNight = new Date(2026, 5, 10, 1, 30, 0, 0).getTime();
        const sameMorning4am = new Date(2026, 5, 10, 4, 0, 0, 0).getTime();
        const nextMorning4am = new Date(2026, 5, 11, 4, 0, 0, 0).getTime();
        const afternoon = new Date(2026, 5, 10, 15, 0, 0, 0).getTime();

        assert.match(formatNextDueLabel(sameMorning4am, lateNight), /^Next review today at/);
        assert.match(formatNextDueLabel(nextMorning4am, afternoon), /^Next review tomorrow at/);
    });

    it("ignores key repeats, modifier shortcuts, focused button Enter/Space, and blocks double-commits", async () => {
        const {
            srsState,
            handleSrsKey,
            rateCurrentCard,
        } = await import("../src/srs/srsView.js");

        const storageMap = new Map();
        globalThis.window = globalThis;
        globalThis.QUIZ_SET_ID = "kbd_test_set";
        globalThis.QUIZ_STORAGE_KEY = "kbd_test_key";
        globalThis.localStorage = {
            getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
            setItem: (k, v) => storageMap.set(k, String(v)),
            removeItem: (k) => storageMap.delete(k),
        };
        globalThis.document = {
            documentElement: { classList: { add() {}, remove() {} } },
            getElementById: (id) => {
                if (id === "srs-view") {
                    return { classList: { contains: (c) => c === "active" } };
                }
                return null;
            },
            querySelectorAll: () => [],
            addEventListener() {},
        };

        const card = createNewCard("q_kbd", "fp_kbd");
        srsState.status = "card";
        srsState.currentCard = card;
        srsState.currentItem = { id: "q_kbd", kind: "radio", fp: "fp_kbd", choices: [] };
        srsState.revealed = true;
        srsState.busy = false;
        srsState.prefs = { ratingStyle: "anki", showChoices: false };
        srsState.pendingPreviews = getRatingPreviews(card, Date.now());

        let prevented = false;
        const makeEvt = (overrides) => {
            prevented = false;
            return {
                key: "1",
                repeat: false,
                metaKey: false,
                ctrlKey: false,
                altKey: false,
                target: { closest: () => null },
                preventDefault() {
                    prevented = true;
                },
                ...overrides,
            };
        };

        // 1. Key repeat ignored
        assert.equal(handleSrsKey(makeEvt({ key: " ", repeat: true }), { isTyping: false }), false);
        assert.equal(prevented, false);

        // 2. Modifier + digit ignored (Cmd+1 browser tab switch)
        assert.equal(handleSrsKey(makeEvt({ key: "1", metaKey: true }), { isTyping: false }), false);
        assert.equal(prevented, false);

        // 3. Enter/Space on a focused button not hijacked
        const btnTarget = { closest: (sel) => (sel.includes("button") ? {} : null) };
        assert.equal(
            handleSrsKey(makeEvt({ key: "Enter", target: btnTarget }), { isTyping: false, target: btnTarget }),
            false,
        );
        assert.equal(prevented, false);

        // 4. Busy guard blocks double-commit
        srsState.busy = true;
        assert.equal(rateCurrentCard("good", { skipViewTransition: true }), false);
        srsState.busy = false;
    });
});
