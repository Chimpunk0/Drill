// Anki-style Flashcards view (Spaced Repetition UI).
// Supports both 4-button Anki intervals and 2-way Swipe / Know-Don't-know modes.

import {
    DEFAULT_SRS_CONFIG,
    computeCardFingerprint,
    getRatingPreviews,
    isLeech,
    selectNextCard,
} from "./srs.js";
import {
    addExtraNewCardsToday,
    clearUndoStack,
    commitCardRating,
    getUndoDepth,
    loadSrsPrefs,
    loadSrsStore,
    reconcileDeckFingerprints,
    resetSrsStore,
    restoreSrsSnapshotRaw,
    saveSrsPrefs,
    saveSrsSubset,
    undoLastCardRating,
} from "./srsStore.js";
import {
    formatLimitBadge,
    parseQuestionLimit,
    sampleShuffledQuestions,
} from "../ui/questionLimit.js";

const srsState = {
    allPoolItems: [], // all extracted items in selected sections
    sectionKey: "",
    questionLimit: null,
    deckItems: [], // active deck (subset when limited, else allPoolItems)
    itemMap: new Map(),
    currentCard: null, // SRS state object
    currentItem: null, // extracted DOM content object
    currentWasNew: false,
    revealed: false,
    pendingPreviews: null, // { again, hard, good, easy } computed ONCE on reveal
    lastSummary: null, // cached summary for header updates (e.g. style toggle)
    lastCardId: null,
    peekChoices: false,
    prefs: { ratingStyle: "anki", showChoices: false },
    countdownTimer: null,
    waitingCard: null,
    status: "idle", // "idle" | "card" | "waiting" | "done" | "cram"
    cramQueue: [],
    cramIndex: 0,
    busy: false, // prevents double-commit during View Transitions or swipe throws
    lastDragEndAt: 0, // suppresses stray tap-to-reveal clicks right after a drag
};

let eventsBound = false;
let visibilityBound = false;

function getSrsView() {
    return document.getElementById("srs-view");
}

function isSrsActive() {
    return Boolean(getSrsView()?.classList.contains("active"));
}

function getActiveSectionIdsForSrs() {
    const checkboxes = Array.from(
        document.querySelectorAll('#filter-list input[type="checkbox"]:checked'),
    );
    return checkboxes.map((cb) => cb.value);
}

function htmlToPlainText(html) {
    const div = document.createElement("div");
    div.innerHTML = html || "";
    return (div.textContent || "").replace(/\s+/g, " ").trim();
}

function shuffleCopy(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Extracts static, non-interactive front & back representations from any quiz
 * question element (mcq, mcq_multi, text, cloze, word_order).
 */
function extractSrsDeckItem(questionEl) {
    const id = questionEl.id;
    const labelEl = questionEl.querySelector(".question-label");
    const audioEl = questionEl.querySelector(".question-audio");
    const imageEl = questionEl.querySelector(".question-image > img, :scope > img");
    const qType = questionEl.dataset.questionType || "";
    const kind =
        qType === "cloze"
            ? "cloze"
            : qType === "word_order"
              ? "word_order"
              : questionEl.querySelector('input[type="text"]')
                ? "text"
                : questionEl.querySelector('input[type="checkbox"]')
                  ? "checkbox"
                  : "radio";

    const labelHTML = labelEl ? labelEl.innerHTML : "";
    const audioHTML = audioEl ? audioEl.outerHTML : "";
    const imageHTML = imageEl ? imageEl.outerHTML : "";
    const promptPlain = htmlToPlainText(labelHTML);

    const item = {
        id,
        kind,
        labelHTML,
        audioHTML,
        imageHTML,
        choices: [],
        hintHTML: "",
        frontExtraHTML: "",
        backAnswerHTML: "",
        answerPlain: "",
        fp: "",
    };

    if (kind === "radio" || kind === "checkbox") {
        const rawAnswer = questionEl.getAttribute("data-answer") || "";
        const correctVals =
            kind === "checkbox"
                ? window.parseMultiAnswerValues
                    ? window.parseMultiAnswerValues(rawAnswer)
                    : rawAnswer.split(",").map((s) => s.trim()).filter(Boolean)
                : [rawAnswer.trim()];
        const correctSet = new Set(correctVals);

        const options = Array.from(questionEl.querySelectorAll(".option"))
            .map((optEl) => {
                const input = optEl.querySelector('input[type="radio"], input[type="checkbox"]');
                const span = optEl.querySelector(".answer-ink") || optEl.querySelector("span");
                if (!input || !span) return null;
                return {
                    value: input.value,
                    html: span.innerHTML,
                    text: htmlToPlainText(span.innerHTML),
                    isCorrect: correctSet.has(input.value),
                };
            })
            .filter(Boolean);

        item.choices = options;
        const correctOpts = options.filter((o) => o.isCorrect);
        item.answerPlain = correctOpts.map((o) => o.text).join(" | ") || rawAnswer;

        if (correctOpts.length > 0) {
            item.backAnswerHTML = `
                <ul class="sr-answer-list">
                    ${correctOpts
                        .map(
                            (o) => `
                        <li class="sr-answer-item">
                            <span class="sr-answer-check" aria-hidden="true">✓</span>
                            <span class="sr-answer-text"><span class="answer-ink">${o.html}</span></span>
                        </li>`,
                        )
                        .join("")}
                </ul>`;
        } else {
            item.backAnswerHTML = `<div class="sr-answer-item"><span class="sr-answer-check" aria-hidden="true">✓</span><span class="sr-answer-text"><span class="answer-ink">${window.escapeHtml(rawAnswer)}</span></span></div>`;
        }
    } else if (kind === "text") {
        const hintEl = questionEl.querySelector(".text-answer-hint");
        item.hintHTML = hintEl ? hintEl.innerHTML : "";
        const rawKeywords = questionEl.getAttribute("data-keywords") || "";
        const rawAnswer = questionEl.getAttribute("data-answer") || "";
        const accepted = rawKeywords
            ? window.parseTextKeywords
                ? window.parseTextKeywords(rawKeywords)
                : [rawKeywords]
            : rawAnswer && rawAnswer !== "text"
              ? [rawAnswer]
              : [];

        item.answerPlain = accepted.join(" | ");
        item.backAnswerHTML = accepted.length
            ? `<ul class="sr-answer-list">
                ${accepted
                    .map(
                        (ans) => `
                    <li class="sr-answer-item">
                        <span class="sr-answer-check" aria-hidden="true">✓</span>
                        <span class="sr-answer-text"><span class="answer-ink">${window.escapeHtml(ans)}</span></span>
                    </li>`,
                    )
                    .join("")}
               </ul>`
            : `<div class="sr-answer-empty">No reference answer provided.</div>`;
    } else if (kind === "cloze") {
        const readingEl = questionEl.querySelector(".cloze-reading");
        const clozeBody = questionEl.querySelector(".cloze-body");
        const answersList = [];

        let frontBodyHTML = "";
        let backBodyHTML = "";

        if (clozeBody) {
            const frontClone = clozeBody.cloneNode(true);
            frontClone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
            frontClone.querySelectorAll(".cloze-blank-wrap").forEach((wrap) => {
                const placeholder = document.createElement("span");
                placeholder.className = "sr-cloze-blank";
                placeholder.textContent = "[…]";
                wrap.replaceWith(placeholder);
            });
            frontBodyHTML = frontClone.outerHTML;

            const backClone = clozeBody.cloneNode(true);
            backClone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
            backClone.querySelectorAll(".cloze-blank-wrap").forEach((wrap) => {
                const ctrl = wrap.querySelector("[data-blank-input]");
                const parsed = window.parseClozeAnswers
                    ? window.parseClozeAnswers(ctrl?.dataset.answers || "[]")
                    : [];
                const display = parsed[0] || "—";
                answersList.push(display);
                const filled = document.createElement("span");
                filled.className = "sr-cloze-filled";
                filled.innerHTML = `<span class="answer-ink">${window.escapeHtml(display)}</span>`;
                wrap.replaceWith(filled);
            });
            backBodyHTML = backClone.outerHTML;
        }

        const readingHTML = readingEl ? `<div class="sr-cloze-reading">${readingEl.innerHTML}</div>` : "";
        item.frontExtraHTML = `${readingHTML}<div class="sr-cloze-front">${frontBodyHTML}</div>`;
        item.backAnswerHTML = `<div class="sr-cloze-back">${backBodyHTML}</div>`;
        item.answerPlain = answersList.join(" | ");
    } else if (kind === "word_order") {
        const orderItems = Array.from(questionEl.querySelectorAll(".word-order-item"));
        const frontRows = [];
        const backRows = [];
        const plainParts = [];

        orderItems.forEach((orderEl) => {
            const prefix = orderEl.querySelector(".word-order-prefix")?.textContent || "";
            let expected = [];
            try {
                expected = JSON.parse(orderEl.dataset.expected || "[]");
            } catch (e) {}
            // Shuffle expected tokens directly so a quiz-mode tray order can never leak the answer.
            let shuffledTokens = shuffleCopy(expected.map(String));
            if (
                shuffledTokens.length > 1 &&
                shuffledTokens.every((t, idx) => t === String(expected[idx]))
            ) {
                [shuffledTokens[0], shuffledTokens[shuffledTokens.length - 1]] = [
                    shuffledTokens[shuffledTokens.length - 1],
                    shuffledTokens[0],
                ];
            }
            const sentence = window.formatWordOrderSentence
                ? window.formatWordOrderSentence(expected)
                : expected.join(" ");
            plainParts.push(sentence);

            frontRows.push(`
                <div class="sr-order-row">
                    ${prefix ? `<span class="sr-order-prefix">${window.escapeHtml(prefix)}</span>` : ""}
                    <div class="sr-order-chips">
                        ${shuffledTokens.map((t) => `<span class="sr-order-chip">${window.escapeHtml(t)}</span>`).join("")}
                    </div>
                </div>`);

            backRows.push(`
                <li class="sr-answer-item">
                    <span class="sr-answer-check" aria-hidden="true">✓</span>
                    <span class="sr-answer-text">
                        ${prefix ? `<strong>${window.escapeHtml(prefix)}</strong> ` : ""}
                        <span class="answer-ink">${window.escapeHtml(sentence)}</span>
                    </span>
                </li>`);
        });

        item.frontExtraHTML = `<div class="sr-order-front">${frontRows.join("")}</div>`;
        item.backAnswerHTML = `<ul class="sr-answer-list">${backRows.join("")}</ul>`;
        item.answerPlain = plainParts.join(" | ");
    }

    item.fp = computeCardFingerprint(promptPlain, item.answerPlain);
    return item;
}

function buildSrsDeck(sectionIds = getActiveSectionIdsForSrs()) {
    const items = [];
    const seen = new Set();
    sectionIds.forEach((secId) => {
        const sec = document.getElementById(secId);
        if (!sec) return;
        sec.querySelectorAll(".question").forEach((q) => {
            if (!q.id || seen.has(q.id)) return;
            seen.add(q.id);
            items.push(extractSrsDeckItem(q));
        });
    });
    return items;
}

function stopCountdownTimer() {
    if (srsState.countdownTimer) {
        clearInterval(srsState.countdownTimer);
        srsState.countdownTimer = null;
    }
}

function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins >= 60) {
        const hrs = Math.floor(mins / 60);
        const remMins = mins % 60;
        return `${hrs}h ${remMins}m`;
    }
    return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatNextDueLabel(nextDueAt, now = Date.now()) {
    if (!nextDueAt) return "No future reviews scheduled yet.";
    const diffMs = nextDueAt - now;
    if (diffMs <= 0) return "Due now";
    const nowDt = new Date(now);
    const dt = new Date(nextDueAt);
    const timeStr = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const nowDayUtc = Date.UTC(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate());
    const dueDayUtc = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const calendarDays = Math.round((dueDayUtc - nowDayUtc) / (24 * 60 * 60 * 1000));

    if (calendarDays <= 0) {
        return `Next review today at ${timeStr}`;
    }
    if (calendarDays === 1) {
        return `Next review tomorrow at ${timeStr}`;
    }
    return `Next review in ${calendarDays} days (${dt.toLocaleDateString()})`;
}

function getCardStateTag(card) {
    if (!card) return "";
    if (card.s === "new") return "New";
    if (card.s === "learning") return "Learning";
    if (card.s === "relearning") return "Relearning";
    if (card.s === "review") {
        return `Review · ${card.ivl || 1}d`;
    }
    return "";
}

function updateHeaderUI(summary = srsState.lastSummary) {
    if (summary) {
        srsState.lastSummary = summary;
    }
    const resolvedSummary = summary || srsState.lastSummary;

    const newEl = document.getElementById("sr-count-new");
    const learningEl = document.getElementById("sr-count-learning");
    const reviewEl = document.getElementById("sr-count-review");
    const stateTagEl = document.getElementById("sr-card-state-tag");
    const cramBadgeEl = document.getElementById("sr-cram-badge");
    const undoBtn = document.getElementById("sr-undo-btn");

    if (srsState.status === "cram") {
        const left = Math.max(0, srsState.cramQueue.length - srsState.cramIndex);
        if (newEl) {
            newEl.textContent = `${left} left`;
            newEl.classList.add("sr-pill-cram");
            newEl.classList.remove("sr-pill-new");
        }
        if (learningEl) learningEl.hidden = true;
        if (reviewEl) reviewEl.hidden = true;
        if (cramBadgeEl) cramBadgeEl.hidden = false;
        if (stateTagEl) {
            stateTagEl.textContent = `Cram · ${Math.min(srsState.cramIndex + 1, srsState.cramQueue.length)} / ${srsState.cramQueue.length}`;
            stateTagEl.classList.remove("is-leech");
        }
        if (undoBtn) undoBtn.hidden = true;
    } else {
        if (newEl) {
            newEl.classList.remove("sr-pill-cram");
            newEl.classList.add("sr-pill-new");
        }
        if (learningEl) learningEl.hidden = false;
        if (reviewEl) reviewEl.hidden = false;
        if (cramBadgeEl) cramBadgeEl.hidden = true;

        const counts = resolvedSummary?.counts || { new: 0, learning: 0, review: 0 };
        if (newEl) newEl.textContent = `${counts.new} new`;
        if (learningEl) learningEl.textContent = `${counts.learning} learning`;
        if (reviewEl) reviewEl.textContent = `${counts.review} review`;

        if (stateTagEl) {
            if (srsState.status === "card" && srsState.currentCard) {
                const leechText = isLeech(srsState.currentCard, DEFAULT_SRS_CONFIG)
                    ? " · Leech"
                    : "";
                stateTagEl.textContent = `${getCardStateTag(srsState.currentCard)}${leechText}`;
                stateTagEl.classList.toggle("is-leech", Boolean(leechText));
            } else {
                stateTagEl.textContent = "";
                stateTagEl.classList.remove("is-leech");
            }
        }
        if (undoBtn) {
            undoBtn.hidden = getUndoDepth() === 0;
        }
    }

    const ankiBtn = document.getElementById("sr-style-anki-btn");
    const swipeBtn = document.getElementById("sr-style-swipe-btn");
    const isSwipe = srsState.prefs.ratingStyle === "swipe";
    if (ankiBtn) ankiBtn.setAttribute("aria-pressed", isSwipe ? "false" : "true");
    if (swipeBtn) swipeBtn.setAttribute("aria-pressed", isSwipe ? "true" : "false");
}

function getExplanationForItem(item) {
    if (!item) return null;
    if (typeof window.getExplanation === "function") {
        return window.getExplanation(item.id, null);
    }
    return window.EXPLANATIONS?.[item.id] || null;
}

function focusPrimaryControl() {
    const view = getSrsView();
    if (!view) return;
    if (!srsState.revealed) {
        document.getElementById("sr-reveal-btn")?.focus({ preventScroll: true });
        return;
    }
    const primary = view.querySelector(
        '[data-sr-rate="good"], [data-sr-cram="good"]',
    );
    primary?.focus({ preventScroll: true });
}

function renderCardMarkup({ manageFocus = false } = {}) {
    const body = document.getElementById("sr-body");
    const footer = document.getElementById("sr-footer");
    const cardEl = document.getElementById("sr-card");
    if (!body || !footer || !cardEl) return;

    const item = srsState.currentItem;
    if (!item) return;

    const isMcq = item.kind === "radio" || item.kind === "checkbox";
    const showChoices = isMcq && (srsState.prefs.showChoices || srsState.peekChoices);
    const displayChoices = isMcq ? item._displayChoices || item.choices : [];

    const letterFor = (i) =>
        i < 26 ? String.fromCharCode(65 + i) : String(i + 1);

    const choicesHTML = showChoices
        ? `<ul class="sr-choices-list${srsState.revealed ? " is-revealed" : ""}">
            ${displayChoices
                .map(
                    (c, i) => `
                <li class="sr-choice-row${srsState.revealed && c.isCorrect ? " is-correct" : ""}">
                    <span class="sr-choice-letter">${srsState.revealed && c.isCorrect ? "✓" : letterFor(i)}</span>
                    <span class="sr-choice-text"><span class="answer-ink">${c.html}</span></span>
                </li>`,
                )
                .join("")}
           </ul>`
        : "";

    const peekToggleHTML =
        isMcq && !srsState.revealed
            ? `<div class="sr-peek-row">
                <button type="button" class="sr-peek-btn" data-sr-action="toggle-peek" aria-pressed="${showChoices ? "true" : "false"}">
                    ${showChoices ? "Hide choices" : "Show choices"} <kbd>C</kbd>
                </button>
               </div>`
            : "";

    const hintHTML =
        item.kind === "text" && item.hintHTML
            ? `<div class="sr-text-hint">${item.hintHTML}</div>`
            : "";

    const exp = srsState.revealed ? getExplanationForItem(item) : null;
    const expHTML = exp
        ? `<div class="sr-explanation">${window.renderExplanationHTML ? window.renderExplanationHTML(exp) : window.escapeHtml(exp)}</div>`
        : "";

    const backSectionHTML = srsState.revealed
        ? `<div class="sr-answer-section" id="sr-answer-section">
            <div class="sr-answer-divider"><span>Answer</span></div>
            <div class="sr-answer-box">
                ${item.backAnswerHTML}
            </div>
            ${expHTML}
           </div>`
        : "";

    const swipeOverlaysHTML =
        srsState.revealed && srsState.prefs.ratingStyle === "swipe"
            ? `<div class="sr-swipe-stamp sr-swipe-stamp--know" id="sr-stamp-know" aria-hidden="true">nailed it ✓</div>
               <div class="sr-swipe-stamp sr-swipe-stamp--again" id="sr-stamp-again" aria-hidden="true">again ✗</div>`
            : "";

    cardEl.classList.toggle("is-revealed", srsState.revealed);
    cardEl.classList.toggle(
        "is-swipeable",
        srsState.revealed && srsState.prefs.ratingStyle === "swipe",
    );
    cardEl.style.transform = "";
    cardEl.style.opacity = "";
    cardEl.style.transition = "";

    body.innerHTML = `
        ${swipeOverlaysHTML}
        <div class="sr-front-section">
            <div class="sr-question-text">${item.labelHTML}</div>
            ${item.audioHTML ? `<div class="sr-question-audio">${item.audioHTML}</div>` : ""}
            ${item.imageHTML ? `<div class="sr-question-image">${item.imageHTML}</div>` : ""}
            ${item.frontExtraHTML}
            ${hintHTML}
            ${choicesHTML}
            ${peekToggleHTML}
        </div>
        ${backSectionHTML}
    `;
    window.normalizeQuizMediaUrls?.(body);

    renderControlsFooter();
    if (manageFocus) {
        focusPrimaryControl();
    }
}

function renderControlsFooter() {
    const controlsEl = document.getElementById("sr-controls");
    const hintEl = document.getElementById("sr-hint");
    if (!controlsEl) return;

    if (srsState.status !== "card" && srsState.status !== "cram") {
        controlsEl.innerHTML = "";
        if (hintEl) hintEl.textContent = "";
        return;
    }

    if (!srsState.revealed) {
        controlsEl.innerHTML = `
            <div class="sr-reveal-wrap">
                <button type="button" class="sr-btn sr-btn-primary sr-btn-reveal" id="sr-reveal-btn" data-sr-action="reveal">
                    Show answer
                </button>
            </div>
        `;
        if (hintEl) {
            const isMcq =
                srsState.currentItem?.kind === "radio" ||
                srsState.currentItem?.kind === "checkbox";
            hintEl.textContent = isMcq
                ? "Space or tap card to reveal · C choices"
                : "Space or tap card to reveal";
        }
        return;
    }

    // Cram mode (non-rescheduling)
    if (srsState.status === "cram") {
        controlsEl.innerHTML = `
            <div class="sr-rating-row sr-rating-row--swipe">
                <button type="button" class="sr-btn sr-btn-again" data-sr-cram="again">
                    <span class="sr-rate-label">✗ Repeat later</span>
                    <span class="sr-rate-interval">this pass</span>
                </button>
                <button type="button" class="sr-btn sr-btn-primary sr-btn-know" data-sr-cram="good">
                    <span class="sr-rate-label">✓ Got it</span>
                    <span class="sr-rate-interval">no reschedule</span>
                </button>
            </div>
        `;
        if (hintEl) {
            hintEl.textContent =
                srsState.prefs.ratingStyle === "swipe"
                    ? "← repeat · → / Space got it · swipe card"
                    : "← / 1 repeat · → / Space got it";
        }
        return;
    }

    const previews = srsState.pendingPreviews;
    if (!previews) return;

    if (srsState.prefs.ratingStyle === "swipe") {
        controlsEl.innerHTML = `
            <div class="sr-swipe-controls">
                <div class="sr-rating-row sr-rating-row--swipe">
                    <button type="button" class="sr-btn sr-btn-again" data-sr-rate="again">
                        <span class="sr-rate-label">✗ Don't know</span>
                        <span class="sr-rate-interval">${previews.again.intervalLabel}</span>
                    </button>
                    <button type="button" class="sr-btn sr-btn-primary sr-btn-know" data-sr-rate="good">
                        <span class="sr-rate-label">✓ Know this</span>
                        <span class="sr-rate-interval">${previews.good.intervalLabel}</span>
                    </button>
                </div>
                <div class="sr-swipe-secondary">
                    <span class="sr-swipe-cue">Swipe card left / right</span>
                    <button type="button" class="sr-easy-link" data-sr-rate="easy">
                        Easy · ${previews.easy.intervalLabel} <kbd>↑</kbd>
                    </button>
                </div>
            </div>
        `;
        if (hintEl) {
            hintEl.textContent = "← / 1 don't know · → / 3 / Space know this · ↑ / 4 easy · Z undo";
        }
    } else {
        controlsEl.innerHTML = `
            <div class="sr-rating-row sr-rating-row--anki">
                <button type="button" class="sr-btn sr-btn-again" data-sr-rate="again">
                    <span class="sr-rate-interval">${previews.again.intervalLabel}</span>
                    <span class="sr-rate-label">Again</span>
                    <kbd class="sr-rate-key">1</kbd>
                </button>
                <button type="button" class="sr-btn sr-btn-hard" data-sr-rate="hard">
                    <span class="sr-rate-interval">${previews.hard.intervalLabel}</span>
                    <span class="sr-rate-label">Hard</span>
                    <kbd class="sr-rate-key">2</kbd>
                </button>
                <button type="button" class="sr-btn sr-btn-primary sr-btn-good" data-sr-rate="good">
                    <span class="sr-rate-interval">${previews.good.intervalLabel}</span>
                    <span class="sr-rate-label">Good</span>
                    <kbd class="sr-rate-key">3</kbd>
                </button>
                <button type="button" class="sr-btn sr-btn-easy" data-sr-rate="easy">
                    <span class="sr-rate-interval">${previews.easy.intervalLabel}</span>
                    <span class="sr-rate-label">Easy</span>
                    <kbd class="sr-rate-key">4</kbd>
                </button>
            </div>
        `;
        if (hintEl) {
            hintEl.textContent = "1 Again · 2 Hard · 3 / Space Good · 4 Easy · Z undo";
        }
    }
}

function renderWaitingScreen(result) {
    stopCountdownTimer();
    srsState.busy = false;
    srsState.status = "waiting";
    srsState.waitingCard = result.card;
    srsState.currentCard = null;
    srsState.currentItem = null;
    srsState.revealed = false;
    srsState.pendingPreviews = null;

    const cardEl = document.getElementById("sr-card");
    if (cardEl) {
        cardEl.classList.remove("is-revealed", "is-swipeable", "is-dragging");
        cardEl.style.transition = "";
        cardEl.style.transform = "";
        cardEl.style.opacity = "";
    }

    updateHeaderUI(result.summary);
    const body = document.getElementById("sr-body");
    const controlsEl = document.getElementById("sr-controls");
    const hintEl = document.getElementById("sr-hint");

    const waitCount = result.summary.waitingLearning.length;
    const initialCountdown = formatCountdown(result.waitMs);
    const earlyBtnClass = result.withinLearnAhead ? "sr-btn sr-btn-primary" : "sr-btn";

    if (body) {
        body.innerHTML = `
            <div class="sr-state-screen sr-waiting-screen">
                <div class="sr-state-kicker">Learning queue</div>
                <div class="sr-countdown-clock" id="sr-countdown-clock">${initialCountdown}</div>
                <p class="sr-state-copy">
                    ${waitCount === 1 ? "1 learning card is" : `${waitCount} learning cards are`} scheduled to return shortly.
                    The card will appear automatically when the timer reaches 0:00.
                </p>
                <div class="sr-state-actions">
                    <button type="button" class="${earlyBtnClass}" data-sr-action="study-early">
                        ${result.withinLearnAhead ? "Study early (learn ahead)" : "Study early now"}
                    </button>
                </div>
            </div>
        `;
    }
    if (controlsEl) controlsEl.innerHTML = "";
    if (hintEl) hintEl.textContent = "Space or Enter to study early";

    const tick = () => {
        if (!isSrsActive() || srsState.status !== "waiting") {
            stopCountdownTimer();
            return;
        }
        const now = Date.now();
        const remaining = (srsState.waitingCard?.dueAt || 0) - now;
        if (remaining <= 0) {
            stopCountdownTimer();
            loadNextSrsCard({ now });
            return;
        }
        const clockEl = document.getElementById("sr-countdown-clock");
        if (clockEl) clockEl.textContent = formatCountdown(remaining);
    };

    srsState.countdownTimer = setInterval(tick, 1000);
}

function renderDoneScreen(result) {
    stopCountdownTimer();
    srsState.busy = false;
    srsState.status = "done";
    srsState.currentCard = null;
    srsState.currentItem = null;
    srsState.revealed = false;
    srsState.pendingPreviews = null;

    const cardEl = document.getElementById("sr-card");
    if (cardEl) {
        cardEl.classList.remove("is-revealed", "is-swipeable", "is-dragging");
        cardEl.style.transition = "";
        cardEl.style.transform = "";
        cardEl.style.opacity = "";
    }

    updateHeaderUI(result.summary);
    const body = document.getElementById("sr-body");
    const controlsEl = document.getElementById("sr-controls");
    const hintEl = document.getElementById("sr-hint");

    const reviewed = result.summary.today.reviewsDone || 0;
    const againCount = result.summary.today.againCount || 0;
    const retentionPct =
        reviewed > 0 ? Math.round(((reviewed - againCount) / reviewed) * 100) : null;
    const nextDueStr = formatNextDueLabel(result.nextDueAt);
    const extraAvailable = result.remainingNewBeyondCap || 0;

    if (body) {
        body.innerHTML = `
            <div class="sr-state-screen sr-done-screen">
                <div class="sr-done-stamp">done for today</div>
                <p class="sr-state-copy sr-done-next">${window.escapeHtml(nextDueStr)}</p>
                <div class="sr-done-stats">
                    <div class="sr-stat-item">
                        <span class="sr-stat-val">${reviewed}</span>
                        <span class="sr-stat-lbl">reviewed today</span>
                    </div>
                    ${
                        retentionPct !== null
                            ? `<div class="sr-stat-item">
                                <span class="sr-stat-val">${retentionPct}%</span>
                                <span class="sr-stat-lbl">recalled</span>
                               </div>`
                            : ""
                    }
                    <div class="sr-stat-item">
                        <span class="sr-stat-val">${result.summary.counts.totalInDeck}</span>
                        <span class="sr-stat-lbl">cards in filter</span>
                    </div>
                </div>
                <div class="sr-state-actions">
                    ${
                        extraAvailable > 0
                            ? `<button type="button" class="sr-btn sr-btn-primary" data-sr-action="more-new">
                                +${Math.min(10, extraAvailable)} new cards today
                               </button>`
                            : ""
                    }
                    <button type="button" class="sr-btn" data-sr-action="start-cram">
                        Study ahead (cram)
                    </button>
                </div>
                <p class="sr-cram-note">Study ahead practices the current deck without changing your SRS schedule.</p>
            </div>
        `;
    }
    if (controlsEl) controlsEl.innerHTML = "";
    if (hintEl) hintEl.textContent = "";
}

function getEffectiveSrsConfig(store) {
    if (srsState.questionLimit !== null && srsState.deckItems.length > 0) {
        const subset = store?.subset;
        const baseline =
            subset && subset.shuffleDay === store?.today?.day
                ? subset.newDoneAtShuffle || 0
                : 0;
        return {
            ...DEFAULT_SRS_CONFIG,
            newPerDay: Math.max(
                DEFAULT_SRS_CONFIG.newPerDay,
                baseline + srsState.deckItems.length,
            ),
        };
    }
    return DEFAULT_SRS_CONFIG;
}

function getSrsSectionKey(sectionIds) {
    return Array.from(new Set(sectionIds || [])).sort().join("|");
}

function syncSrsLimitUI() {
    const total = srsState.allPoolItems.length;
    const resolved = parseQuestionLimit(srsState.questionLimit, total);
    const displayVal = resolved ?? Math.max(1, total);

    const toggleBtn = document.getElementById("sr-limit-toggle-btn");
    const slider = document.getElementById("sr-limit-slider");
    const input = document.getElementById("sr-limit-input");
    const totalEl = document.getElementById("sr-limit-total");

    if (toggleBtn) {
        toggleBtn.textContent = formatLimitBadge(resolved, total);
        toggleBtn.classList.toggle("is-limited", resolved !== null);
    }
    if (slider) {
        slider.min = "1";
        slider.max = String(Math.max(1, total));
        slider.value = String(Math.min(displayVal, Math.max(1, total)));
        slider.disabled = total <= 1;
    }
    if (input) {
        input.min = "1";
        input.max = String(Math.max(1, total));
        input.value = String(Math.min(displayVal, Math.max(1, total)));
        input.disabled = total <= 1;
    }
    if (totalEl) {
        totalEl.textContent = `of ${total}`;
    }
}

function setSrsLimitDrawerOpen(open) {
    const drawer = document.getElementById("sr-limit-drawer");
    const toggleBtn = document.getElementById("sr-limit-toggle-btn");
    if (!drawer || !toggleBtn) return;
    drawer.hidden = !open;
    toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
        syncSrsLimitUI();
    }
}

function resolveDeckItemsForPool(poolItems, sectionKey, { forceReshuffle = false, explicitLimit = undefined } = {}) {
    const now = Date.now();
    const store = loadSrsStore(now);
    const poolMap = new Map(poolItems.map((item) => [item.id, item]));

    // Keep the user's saved requested limit even when sections temporarily narrow below it;
    // only an explicit All/null or explicitLimit >= total clears the saved limit.
    const requestedLimit =
        explicitLimit !== undefined
            ? parseQuestionLimit(explicitLimit, poolItems.length)
            : store.subset?.limit ?? null;

    if (requestedLimit === null) {
        srsState.questionLimit = null;
        if (forceReshuffle || store.subset !== null) {
            saveSrsSubset(null, now);
        }
        return forceReshuffle ? sampleShuffledQuestions(poolItems, null) : poolItems;
    }

    const effectiveCount = Math.min(requestedLimit, poolItems.length);

    // Reuse saved random subset on reload when sections haven't changed and all cards still exist
    if (
        !forceReshuffle &&
        store.subset &&
        store.subset.sectionKey === sectionKey &&
        store.subset.limit === requestedLimit &&
        store.subset.cardIds.length === effectiveCount &&
        store.subset.cardIds.every((id) => poolMap.has(id))
    ) {
        srsState.questionLimit = requestedLimit < poolItems.length ? requestedLimit : null;
        return store.subset.cardIds.map((id) => poolMap.get(id));
    }

    const sampled = sampleShuffledQuestions(poolItems, effectiveCount < poolItems.length ? effectiveCount : null);
    srsState.questionLimit = requestedLimit < poolItems.length ? requestedLimit : null;
    saveSrsSubset(
        {
            limit: requestedLimit,
            cardIds: sampled.map((item) => item.id),
            sectionKey,
            newDoneAtShuffle: store.today.newDone || 0,
            shuffleDay: store.today.day,
        },
        now,
    );
    return sampled;
}

function applySrsQuestionLimit(rawLimit) {
    const total = srsState.allPoolItems.length;
    if (total === 0) return;

    const resolved = parseQuestionLimit(rawLimit, total);
    const nextDeck = resolveDeckItemsForPool(
        srsState.allPoolItems,
        srsState.sectionKey,
        { forceReshuffle: true, explicitLimit: resolved },
    );
    clearUndoStack();
    srsState.deckItems = nextDeck;
    srsState.itemMap = new Map(nextDeck.map((item) => [item.id, item]));
    srsState.lastCardId = null;
    srsState.busy = false;
    syncSrsLimitUI();
    setSrsLimitDrawerOpen(false);
    loadNextSrsCard({ now: Date.now() });

    if (resolved !== null) {
        window.showToast?.(`Shuffled ${resolved} of ${total} flashcards.`);
    } else {
        window.showToast?.(`Showing all ${total} flashcards.`);
    }
}

function loadNextSrsCard({
    now = Date.now(),
    pullEarly = false,
    forceCardId = null,
    manageFocus = false,
} = {}) {
    stopCountdownTimer();
    srsState.busy = false;
    const store = loadSrsStore(now);
    const activeCfg = getEffectiveSrsConfig(store);

    if (forceCardId && srsState.itemMap.has(forceCardId)) {
        const item = srsState.itemMap.get(forceCardId);
        const stored = store.cards[forceCardId];
        const summaryResult = selectNextCard(
            srsState.deckItems,
            store.cards,
            store.today,
            now,
            activeCfg,
            { lastCardId: null },
        );
        const card = stored || {
            id: forceCardId,
            s: "new",
            dueAt: 0,
            dueDay: null,
            ivl: 0,
            ease: DEFAULT_SRS_CONFIG.startingEase,
            step: 0,
            reps: 0,
            lapses: 0,
            fp: item.fp,
        };
        item._displayChoices = shuffleCopy(item.choices);
        srsState.status = "card";
        srsState.currentCard = card;
        srsState.currentItem = item;
        srsState.currentWasNew = card.s === "new";
        srsState.revealed = false;
        srsState.pendingPreviews = null;
        srsState.peekChoices = false;
        updateHeaderUI(summaryResult.summary);
        renderCardMarkup({ manageFocus });
        return;
    }

    const result = selectNextCard(
        srsState.deckItems,
        store.cards,
        store.today,
        now,
        activeCfg,
        { lastCardId: srsState.lastCardId, pullLearnAhead: pullEarly },
    );

    if (result.status === "waiting") {
        if (pullEarly && result.card) {
            const item = srsState.itemMap.get(result.card.id);
            if (item) {
                item._displayChoices = shuffleCopy(item.choices);
                srsState.status = "card";
                srsState.currentCard = result.card;
                srsState.currentItem = item;
                srsState.currentWasNew = false;
                srsState.revealed = false;
                srsState.pendingPreviews = null;
                srsState.peekChoices = false;
                updateHeaderUI(result.summary);
                renderCardMarkup({ manageFocus });
                return;
            }
        }
        renderWaitingScreen(result);
        return;
    }

    if (result.status === "done") {
        renderDoneScreen(result);
        return;
    }

    const item = srsState.itemMap.get(result.card.id);
    if (!item) {
        renderDoneScreen({
            status: "done",
            nextDueAt: null,
            remainingNewBeyondCap: 0,
            summary: result.summary,
        });
        return;
    }

    item._displayChoices = shuffleCopy(item.choices);
    srsState.status = "card";
    srsState.currentCard = result.card;
    srsState.currentItem = item;
    srsState.currentWasNew = result.card.s === "new";
    srsState.revealed = false;
    srsState.pendingPreviews = null;
    srsState.peekChoices = false;

    updateHeaderUI(result.summary);
    renderCardMarkup({ manageFocus });
}

function revealAnswer({ manageFocus = true } = {}) {
    if (srsState.busy || srsState.revealed) return;
    if (srsState.status !== "card" && srsState.status !== "cram") return;
    srsState.revealed = true;
    if (srsState.status === "card" && srsState.currentCard) {
        // Previews are computed once at reveal time (intraday dueAt anchored to reveal)
        // so the button label always matches the exact state applied on click.
        srsState.pendingPreviews = getRatingPreviews(
            srsState.currentCard,
            Date.now(),
            DEFAULT_SRS_CONFIG,
        );
    }
    renderCardMarkup({ manageFocus });
    const answerSec = document.getElementById("sr-answer-section");
    answerSec?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function withSrsCardTransition(update, direction = "right") {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!document.startViewTransition || reduceMotion) {
        update();
        return;
    }
    const cls = direction === "left" ? "vt-sr-left" : "vt-sr-right";
    root.classList.add("vt-card", cls);
    const transition = document.startViewTransition(update);
    transition.finished.finally(() => root.classList.remove("vt-card", cls));
}

function rateCurrentCard(rating, { skipViewTransition = false, manageFocus = true } = {}) {
    if (srsState.busy) return false;
    if (srsState.status !== "card" || !srsState.revealed || !srsState.currentCard) return false;
    const outcome = srsState.pendingPreviews?.[rating];
    if (!outcome) return false;

    srsState.busy = true;
    const cardId = srsState.currentCard.id;
    commitCardRating(
        {
            cardId,
            fp: srsState.currentItem?.fp || "",
            rating,
            outcome,
            wasNew: srsState.currentWasNew,
        },
        Date.now(),
    );
    srsState.lastCardId = cardId;

    const advance = () => loadNextSrsCard({ now: Date.now(), manageFocus });
    if (skipViewTransition) {
        advance();
    } else {
        withSrsCardTransition(advance, rating === "again" ? "left" : "right");
    }
    return true;
}

function startCramSession() {
    stopCountdownTimer();
    if (!srsState.deckItems.length) return;
    srsState.busy = false;
    srsState.status = "cram";
    srsState.cramQueue = shuffleCopy(srsState.deckItems);
    srsState.cramIndex = 0;
    loadCramCard();
}

function loadCramCard({ manageFocus = false } = {}) {
    srsState.busy = false;
    if (srsState.cramIndex >= srsState.cramQueue.length) {
        window.showToast?.("Cram pass complete!");
        loadNextSrsCard({ now: Date.now(), manageFocus });
        return;
    }
    const item = srsState.cramQueue[srsState.cramIndex];
    item._displayChoices = shuffleCopy(item.choices);
    srsState.currentItem = item;
    srsState.currentCard = null;
    srsState.revealed = false;
    srsState.pendingPreviews = null;
    srsState.peekChoices = false;
    updateHeaderUI(null);
    renderCardMarkup({ manageFocus });
}

function rateCramCard(choice, { skipViewTransition = false, manageFocus = true } = {}) {
    if (srsState.busy) return false;
    if (srsState.status !== "cram" || !srsState.revealed) return false;
    srsState.busy = true;
    if (choice === "again" && srsState.currentItem) {
        srsState.cramQueue.push(srsState.currentItem);
    }
    const advance = () => {
        srsState.cramIndex += 1;
        loadCramCard({ manageFocus });
    };
    if (skipViewTransition) {
        advance();
    } else {
        withSrsCardTransition(advance, choice === "again" ? "left" : "right");
    }
    return true;
}

function handleUndoSrs() {
    if (srsState.busy || srsState.status === "cram") return;
    const res = undoLastCardRating(Date.now());
    if (!res) {
        window.showToast?.("Nothing to undo.");
        return;
    }
    srsState.lastCardId = null;
    loadNextSrsCard({ now: Date.now(), forceCardId: res.undone.cardId, manageFocus: true });
    window.showToast?.("Last rating undone.");
}

function setRatingStyle(style) {
    const next = style === "swipe" ? "swipe" : "anki";
    srsState.prefs = saveSrsPrefs({ ratingStyle: next });
    const cardEl = document.getElementById("sr-card");
    if (cardEl) {
        cardEl.classList.toggle("is-swipeable", srsState.revealed && next === "swipe");
    }
    updateHeaderUI(srsState.lastSummary);
    if (srsState.status === "card" || srsState.status === "cram") {
        renderCardMarkup({ manageFocus: false });
    }
}

function handleResetDeckProgress() {
    const ids = srsState.deckItems.map((i) => i.id);
    if (!ids.length) return;
    const scopeText =
        srsState.questionLimit !== null
            ? `the ${ids.length} cards in the current limited deck`
            : `the ${ids.length} cards in the selected sections`;
    const confirmed = window.confirm(
        `Reset flashcard scheduling progress for ${scopeText}?`,
    );
    if (!confirmed) return;

    const rawSnapshot = resetSrsStore(ids, Date.now());
    srsState.lastCardId = null;
    loadNextSrsCard({ now: Date.now() });

    window.showToast?.("Flashcard progress reset.", {
        action: {
            label: "Undo",
            onClick: () => {
                restoreSrsSnapshotRaw(rawSnapshot);
                const restoredDeck = resolveDeckItemsForPool(
                    srsState.allPoolItems,
                    srsState.sectionKey,
                );
                srsState.deckItems = restoredDeck;
                srsState.itemMap = new Map(restoredDeck.map((item) => [item.id, item]));
                syncSrsLimitUI();
                loadNextSrsCard({ now: Date.now() });
            },
        },
    });
}

// ── Swipe Pointer Gesture Engine (horizontal left/right on revealed card) ─
function bindSwipeGestures() {
    const cardEl = document.getElementById("sr-card");
    if (!cardEl || cardEl.dataset.swipeBound === "1") return;
    cardEl.dataset.swipeBound = "1";

    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let dragging = false;
    let lockedHorizontal = false;
    let lastDx = 0;
    let lastDy = 0;

    const resetVisuals = (animate = true) => {
        const reduceMotion = window.matchMedia?.(
            "(prefers-reduced-motion: reduce)",
        ).matches;
        cardEl.style.transition =
            animate && !reduceMotion
                ? "transform 0.25s var(--ease-spring), opacity 0.2s ease"
                : "none";
        cardEl.style.transform = "";
        cardEl.style.opacity = "";
        cardEl.classList.remove("is-dragging");
        const know = document.getElementById("sr-stamp-know");
        const again = document.getElementById("sr-stamp-again");
        if (know) know.style.opacity = "0";
        if (again) again.style.opacity = "0";
    };

    cardEl.addEventListener("pointerdown", (e) => {
        if (srsState.busy) return;
        if (srsState.prefs.ratingStyle !== "swipe") return;
        if (!srsState.revealed) return;
        if (srsState.status !== "card" && srsState.status !== "cram") return;
        if (e.button !== 0 && e.pointerType === "mouse") return;

        // Ignore screen edges (iOS back gesture / mobile drawer)
        if (e.clientX < 24 || e.clientX > window.innerWidth - 24) return;

        // Ignore interactive controls, links, audio, scrollable code blocks
        if (
            e.target.closest(
                "button, a, audio, input, select, textarea, pre, .codeblock, .sr-header, .sr-footer, .sr-controls",
            )
        ) {
            return;
        }

        pointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        startTime = performance.now();
        dragging = false;
        lockedHorizontal = false;
        lastDx = 0;
        lastDy = 0;
    });

    cardEl.addEventListener("pointermove", (e) => {
        if (pointerId === null || e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);

        // Require >=10px movement before engaging horizontal swipe
        if (!lockedHorizontal) {
            if (absX < 10 && absY < 10) return;
            if (absX >= absY * 1.15) {
                lockedHorizontal = true;
                dragging = true;
                cardEl.classList.add("is-dragging");
                try {
                    cardEl.setPointerCapture(pointerId);
                } catch (err) {}
            } else {
                // Vertical scroll — hand off cleanly to browser scrolling
                pointerId = null;
                return;
            }
        }

        if (!dragging) return;
        lastDx = dx;
        lastDy = dy;

        const reduceMotion = window.matchMedia?.(
            "(prefers-reduced-motion: reduce)",
        ).matches;
        const width = cardEl.offsetWidth || 400;
        const threshold = Math.max(85, width * 0.28);

        cardEl.style.transition = "none";
        if (!reduceMotion) {
            const rot = Math.max(-14, Math.min(14, dx * 0.038));
            cardEl.style.transform = `translate3d(${dx}px, ${dy * 0.14}px, 0) rotate(${rot}deg)`;
        }

        const know = document.getElementById("sr-stamp-know");
        const again = document.getElementById("sr-stamp-again");
        const ratio = Math.min(1, Math.abs(dx) / threshold);
        if (know) know.style.opacity = dx > 16 ? String(ratio) : "0";
        if (again) again.style.opacity = dx < -16 ? String(ratio) : "0";
    });

    const finishGesture = (e, cancelled = false) => {
        if (pointerId === null || e.pointerId !== pointerId) return;
        try {
            if (cardEl.hasPointerCapture(pointerId)) {
                cardEl.releasePointerCapture(pointerId);
            }
        } catch (err) {}
        pointerId = null;

        if (!dragging || cancelled) {
            if (dragging) {
                srsState.lastDragEndAt = performance.now();
                resetVisuals(true);
            }
            dragging = false;
            lockedHorizontal = false;
            return;
        }

        dragging = false;
        lockedHorizontal = false;
        srsState.lastDragEndAt = performance.now();

        const elapsed = Math.max(16, performance.now() - startTime);
        const vx = lastDx / elapsed; // px/ms
        const width = cardEl.offsetWidth || 400;
        const threshold = Math.max(85, width * 0.28);

        let chosen = null;
        if (lastDx >= threshold || (lastDx > 36 && vx > 0.55)) {
            chosen = "good";
        } else if (lastDx <= -threshold || (lastDx < -36 && vx < -0.55)) {
            chosen = "again";
        }

        if (!chosen) {
            resetVisuals(true);
            return;
        }

        const reduceMotion = window.matchMedia?.(
            "(prefers-reduced-motion: reduce)",
        ).matches;
        const commitNow = () => {
            srsState.busy = false;
            cardEl.classList.remove("is-dragging");
            if (srsState.status === "cram") {
                rateCramCard(chosen, { skipViewTransition: true, manageFocus: false });
            } else {
                rateCurrentCard(chosen, { skipViewTransition: true, manageFocus: false });
            }
        };

        if (reduceMotion) {
            commitNow();
            return;
        }

        // Block any parallel keyboard/button clicks while throwing card off the desk.
        srsState.busy = true;
        cardEl.style.transition =
            "transform 0.22s var(--ease-out), opacity 0.2s ease";
        if (chosen === "again") {
            cardEl.style.transform = `translate3d(${-width * 1.15}px, 36px, 0) rotate(-14deg)`;
        } else {
            cardEl.style.transform = `translate3d(${width * 1.15}px, 36px, 0) rotate(14deg)`;
        }
        cardEl.style.opacity = "0";
        setTimeout(commitNow, 215);
    };

    cardEl.addEventListener("pointerup", (e) => finishGesture(e, false));
    cardEl.addEventListener("pointercancel", (e) => finishGesture(e, true));
}

function bindSrsEvents() {
    if (eventsBound) return;
    const view = getSrsView();
    if (!view) return;
    eventsBound = true;

    bindSwipeGestures();

    const limitSlider = document.getElementById("sr-limit-slider");
    const limitInput = document.getElementById("sr-limit-input");
    if (limitSlider && limitInput) {
        limitSlider.addEventListener("input", () => {
            limitInput.value = limitSlider.value;
        });
        limitInput.addEventListener("input", () => {
            const max = Math.max(1, Number(limitSlider.max) || 1);
            const val = Math.floor(Number(limitInput.value));
            if (Number.isFinite(val) && val >= 1) {
                limitSlider.value = String(Math.min(max, val));
            }
        });
        limitInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                applySrsQuestionLimit(limitInput.value);
            } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setSrsLimitDrawerOpen(false);
                document.getElementById("sr-limit-toggle-btn")?.focus();
            }
        });
    }

    view.addEventListener("click", (e) => {
        const limitToggle = e.target.closest("#sr-limit-toggle-btn");
        if (limitToggle) {
            const drawer = document.getElementById("sr-limit-drawer");
            setSrsLimitDrawerOpen(Boolean(drawer?.hidden));
            return;
        }

        const limitAll = e.target.closest("#sr-limit-all-btn");
        if (limitAll) {
            applySrsQuestionLimit(null);
            return;
        }

        const limitApply = e.target.closest("#sr-limit-apply-btn");
        if (limitApply) {
            const inp = document.getElementById("sr-limit-input");
            applySrsQuestionLimit(inp?.value);
            return;
        }

        const closeBtn = e.target.closest("#sr-close-btn");
        if (closeBtn) {
            window.setMode?.("quiz");
            return;
        }

        const styleAnki = e.target.closest("#sr-style-anki-btn");
        if (styleAnki) {
            setRatingStyle("anki");
            return;
        }

        const styleSwipe = e.target.closest("#sr-style-swipe-btn");
        if (styleSwipe) {
            setRatingStyle("swipe");
            return;
        }

        const undoBtn = e.target.closest("#sr-undo-btn");
        if (undoBtn) {
            handleUndoSrs();
            return;
        }

        const resetBtn = e.target.closest("#sr-reset-btn");
        if (resetBtn) {
            handleResetDeckProgress();
            return;
        }

        const rateBtn = e.target.closest("[data-sr-rate]");
        if (rateBtn) {
            rateCurrentCard(rateBtn.dataset.srRate);
            return;
        }

        const cramBtn = e.target.closest("[data-sr-cram]");
        if (cramBtn) {
            rateCramCard(cramBtn.dataset.srCram);
            return;
        }

        const actionBtn = e.target.closest("[data-sr-action]");
        if (actionBtn) {
            const act = actionBtn.dataset.srAction;
            const viaKeyboard = e.detail === 0;
            if (act === "reveal") {
                revealAnswer({ manageFocus: viaKeyboard });
            } else if (act === "toggle-peek") {
                srsState.peekChoices = !srsState.peekChoices;
                renderCardMarkup({ manageFocus: false });
            } else if (act === "study-early") {
                loadNextSrsCard({ now: Date.now(), pullEarly: true, manageFocus: viaKeyboard });
            } else if (act === "more-new") {
                addExtraNewCardsToday(10, Date.now());
                loadNextSrsCard({ now: Date.now(), manageFocus: viaKeyboard });
            } else if (act === "start-cram") {
                startCramSession();
            }
            return;
        }

        // Tapping the front of the card body reveals the answer (unless right after a drag or selecting text)
        const bodyClick = e.target.closest("#sr-body");
        if (
            bodyClick &&
            !srsState.revealed &&
            !srsState.busy &&
            performance.now() - srsState.lastDragEndAt > 350 &&
            (srsState.status === "card" || srsState.status === "cram") &&
            !e.target.closest("button, a, audio, input, select, textarea")
        ) {
            const sel = window.getSelection?.();
            if (sel && String(sel).trim().length > 0) return;
            revealAnswer({ manageFocus: false });
        }
    });

    if (!visibilityBound) {
        visibilityBound = true;
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && isSrsActive() && srsState.status === "waiting") {
                const remaining = (srsState.waitingCard?.dueAt || 0) - Date.now();
                if (remaining <= 0) {
                    loadNextSrsCard({ now: Date.now() });
                } else {
                    const clockEl = document.getElementById("sr-countdown-clock");
                    if (clockEl) clockEl.textContent = formatCountdown(remaining);
                }
            }
        });
    }
}

function enterSrsMode({ silent = false } = {}) {
    bindSrsEvents();
    srsState.busy = false;
    srsState.prefs = loadSrsPrefs();
    const sectionIds = getActiveSectionIdsForSrs();
    const poolItems = buildSrsDeck(sectionIds);
    if (poolItems.length === 0) {
        window.showToast?.("No sections are selected.");
        return false;
    }

    srsState.allPoolItems = poolItems;
    srsState.sectionKey = getSrsSectionKey(sectionIds);
    reconcileDeckFingerprints(poolItems, Date.now());
    const activeItems = resolveDeckItemsForPool(poolItems, srsState.sectionKey);
    srsState.deckItems = activeItems;
    srsState.itemMap = new Map(activeItems.map((item) => [item.id, item]));
    syncSrsLimitUI();

    if (!silent && window.innerWidth <= 768 && window.sidebarVisible) {
        window.toggleSidebar?.();
    }
    if (!silent) window.scrollTo?.({ top: 0, behavior: "smooth" });

    loadNextSrsCard({ now: Date.now() });
    return true;
}

function onLeaveSrsMode() {
    stopCountdownTimer();
    srsState.busy = false;
}

function applySrsSectionFilter(sectionIds = getActiveSectionIdsForSrs()) {
    if (!isSrsActive()) return false;
    const poolItems = buildSrsDeck(sectionIds);
    if (poolItems.length === 0) {
        window.setMode?.("quiz");
        window.showToast?.("No questions in the selected sections.");
        return false;
    }
    srsState.allPoolItems = poolItems;
    srsState.sectionKey = getSrsSectionKey(sectionIds);
    reconcileDeckFingerprints(poolItems, Date.now());
    const activeItems = resolveDeckItemsForPool(poolItems, srsState.sectionKey);
    srsState.deckItems = activeItems;
    srsState.itemMap = new Map(activeItems.map((item) => [item.id, item]));
    srsState.lastCardId = null;
    srsState.busy = false;
    syncSrsLimitUI();
    if (window.innerWidth <= 768 && window.sidebarVisible) {
        window.toggleSidebar?.();
    }
    window.scrollTo?.({ top: 0, behavior: "smooth" });
    loadNextSrsCard({ now: Date.now() });
    return true;
}

function handleSrsKey(e, { isTyping, target } = {}) {
    if (!isSrsActive()) return false;

    if (e.key === "Escape") {
        const drawer = document.getElementById("sr-limit-drawer");
        if (drawer && !drawer.hidden) {
            e.preventDefault();
            setSrsLimitDrawerOpen(false);
            document.getElementById("sr-limit-toggle-btn")?.focus();
            return true;
        }
        if (isTyping) return false;
        window.setMode?.("quiz");
        return true;
    }

    if (isTyping) return false;

    // Undo: Ctrl+Z / Cmd+Z or plain 'z'
    if (
        ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") ||
        (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "z")
    ) {
        if (srsState.status !== "cram" && !srsState.busy && getUndoDepth() > 0) {
            e.preventDefault();
            handleUndoSrs();
            return true;
        }
        return false;
    }

    // Never hijack browser shortcuts like Cmd/Ctrl+1..4 or Alt+Arrow
    if (e.metaKey || e.ctrlKey || e.altKey) return false;

    // Prevent key-repeat from burning through cards when holding Space/Enter/digits
    if (e.repeat) return false;

    // Never hijack Enter/Space when a button or link has keyboard focus
    const elTarget = target || e.target;
    if (
        (e.key === " " || e.key === "Enter") &&
        elTarget?.closest?.('button, a, [role="button"]')
    ) {
        return false;
    }

    if (srsState.busy) return false;

    if (srsState.status === "waiting") {
        if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            loadNextSrsCard({ now: Date.now(), pullEarly: true, manageFocus: true });
            return true;
        }
        return false;
    }

    if (srsState.status !== "card" && srsState.status !== "cram") {
        return false;
    }

    // Front side keys
    if (!srsState.revealed) {
        if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            revealAnswer({ manageFocus: true });
            return true;
        }
        if (
            e.key.toLowerCase() === "c" &&
            (srsState.currentItem?.kind === "radio" ||
                srsState.currentItem?.kind === "checkbox")
        ) {
            e.preventDefault();
            srsState.peekChoices = !srsState.peekChoices;
            renderCardMarkup({ manageFocus: false });
            return true;
        }
        return false;
    }

    // Revealed Cram mode
    if (srsState.status === "cram") {
        if (e.key === "ArrowLeft" || e.key === "1") {
            e.preventDefault();
            rateCramCard("again");
            return true;
        }
        if (e.key === "ArrowRight" || e.key === "3" || e.key === " " || e.key === "Enter") {
            e.preventDefault();
            rateCramCard("good");
            return true;
        }
        return false;
    }

    // Revealed SRS card keys — 1 Again, 2 Hard, 3 Good/Know, 4 Easy consistent across both styles
    if (srsState.prefs.ratingStyle === "swipe") {
        if (e.key === "ArrowLeft" || e.key === "1") {
            e.preventDefault();
            rateCurrentCard("again");
            return true;
        }
        if (e.key === "ArrowRight" || e.key === "3" || e.key === " " || e.key === "Enter") {
            e.preventDefault();
            rateCurrentCard("good");
            return true;
        }
        if (e.key === "ArrowUp" || e.key === "4") {
            e.preventDefault();
            rateCurrentCard("easy");
            return true;
        }
    } else {
        if (e.key === "1") {
            e.preventDefault();
            rateCurrentCard("again");
            return true;
        }
        if (e.key === "2") {
            e.preventDefault();
            rateCurrentCard("hard");
            return true;
        }
        if (e.key === "3" || e.key === " " || e.key === "Enter") {
            e.preventDefault();
            rateCurrentCard("good");
            return true;
        }
        if (e.key === "4") {
            e.preventDefault();
            rateCurrentCard("easy");
            return true;
        }
    }

    return false;
}

Object.assign(window, {
    enterSrsMode,
    onLeaveSrsMode,
    applySrsSectionFilter,
    handleSrsKey,
    setRatingStyle,
    handleUndoSrs,
    applySrsQuestionLimit,
    syncSrsLimitUI,
});

export {
    srsState,
    extractSrsDeckItem,
    buildSrsDeck,
    formatNextDueLabel,
    enterSrsMode,
    onLeaveSrsMode,
    applySrsSectionFilter,
    handleSrsKey,
    setRatingStyle,
    handleUndoSrs,
    rateCurrentCard,
    applySrsQuestionLimit,
    syncSrsLimitUI,
};
