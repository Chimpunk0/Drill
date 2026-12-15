// ── FOCUS MODE (one-by-one interactive question cards) ───────────────────

import {
    formatLimitBadge,
    parseQuestionLimit,
    sampleShuffledQuestions,
} from "../ui/questionLimit.js";

let focusLimitBound = false;

function getFocusView() {
    return document.getElementById("focus-view");
}

function getActiveSectionIds() {
    return normalizeSectionIds(
        Array.from(
            document.querySelectorAll(
                '#filter-list input[type="checkbox"]:checked',
            ),
        ).map((cb) => cb.value),
    );
}

function getFocusPoolQuestions(sectionIds = getActiveSectionIds()) {
    const activeSections = normalizeSectionIds(sectionIds);
    const allQuestions = [];
    activeSections.forEach((secId) => {
        const sec = document.getElementById(secId);
        if (!sec) return;
        sec.querySelectorAll(".question").forEach((q) => {
            allQuestions.push(refreshFocusCardFromDom({ qId: q.id }));
        });
    });
    return allQuestions;
}

function buildFocusQueue(sectionIds = getActiveSectionIds(), limit = undefined) {
    const allQuestions = getFocusPoolQuestions(sectionIds);
    const effectiveLimit =
        limit === undefined ? window.loadFocusQuestionLimit?.() ?? null : limit;
    return sampleShuffledQuestions(allQuestions, effectiveLimit);
}

function syncFocusLimitUI(sectionIds = foSectionIds.length ? foSectionIds : getActiveSectionIds()) {
    const total = getFocusPoolQuestions(sectionIds).length;
    const savedLimit = window.loadFocusQuestionLimit?.() ?? null;
    const resolved = parseQuestionLimit(savedLimit, total);
    const displayVal = resolved ?? Math.max(1, total);

    const toggleBtn = document.getElementById("fo-limit-toggle-btn");
    const slider = document.getElementById("fo-limit-slider");
    const input = document.getElementById("fo-limit-input");
    const totalEl = document.getElementById("fo-limit-total");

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

function setFocusLimitDrawerOpen(open) {
    const drawer = document.getElementById("fo-limit-drawer");
    const toggleBtn = document.getElementById("fo-limit-toggle-btn");
    if (!drawer || !toggleBtn) return;
    drawer.hidden = !open;
    toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
        syncFocusLimitUI();
    }
}

function applyFocusQuestionLimit(rawLimit) {
    const sectionIds = foSectionIds.length ? [...foSectionIds] : getActiveSectionIds();
    const total = getFocusPoolQuestions(sectionIds).length;
    if (total === 0) {
        showToast("No questions in the selected sections.");
        return;
    }

    const resolved = parseQuestionLimit(rawLimit, total);
    window.saveFocusQuestionLimit?.(resolved);
    clearFocusProgress(sectionIds);
    startNewFocusSession(sectionIds);
    resetFocusFooter();
    renderFocusCard(null, { forceOpen: true });
    syncFocusLimitUI(sectionIds);
    setFocusLimitDrawerOpen(false);

    if (resolved !== null) {
        showToast(`Shuffled ${resolved} of ${total} questions.`);
    } else {
        showToast(`Shuffled all ${total} questions.`);
    }
}

function bindFocusLimitControls() {
    if (focusLimitBound) return;
    const toggleBtn = document.getElementById("fo-limit-toggle-btn");
    const slider = document.getElementById("fo-limit-slider");
    const input = document.getElementById("fo-limit-input");
    const allBtn = document.getElementById("fo-limit-all-btn");
    const applyBtn = document.getElementById("fo-limit-apply-btn");
    if (!toggleBtn || !slider || !input) return;
    focusLimitBound = true;

    toggleBtn.addEventListener("click", () => {
        const drawer = document.getElementById("fo-limit-drawer");
        setFocusLimitDrawerOpen(Boolean(drawer?.hidden));
    });

    slider.addEventListener("input", () => {
        input.value = slider.value;
    });

    input.addEventListener("input", () => {
        const max = Math.max(1, Number(slider.max) || 1);
        const val = Math.floor(Number(input.value));
        if (Number.isFinite(val) && val >= 1) {
            slider.value = String(Math.min(max, val));
        }
    });

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            applyFocusQuestionLimit(input.value);
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setFocusLimitDrawerOpen(false);
            toggleBtn.focus();
        }
    });

    allBtn?.addEventListener("click", () => {
        applyFocusQuestionLimit(null);
    });

    applyBtn?.addEventListener("click", () => {
        applyFocusQuestionLimit(input.value);
    });
}

function startNewFocusSession(sectionIds = getActiveSectionIds()) {
    foSectionIds = normalizeSectionIds(sectionIds);
    foQueue = buildFocusQueue(foSectionIds);
    foIndex = 0;
    foCorrect = 0;
    foWrong = 0;
    foSessionInitialLength = foQueue.length;
    foAnswered = false;
}

function buildMergedFocusSession(savedSession, targetSectionIds) {
    if (!isFocusSessionValid(savedSession)) return null;
    const activeLimit = window.loadFocusQuestionLimit?.() ?? null;
    if (activeLimit !== null) return null;
    const normalizedTarget = normalizeSectionIds(targetSectionIds);
    const targetQueue = buildFocusQueue(normalizedTarget, null);
    const targetIds = new Set(targetQueue.map((card) => card.qId));
    const savedIds = new Set(savedSession.queue.map((card) => card.qId));
    const canReuseSavedQueue = savedSession.queue.every((card) =>
        targetIds.has(card.qId),
    );
    if (!canReuseSavedQueue) return null;

    const addedCards = targetQueue.filter((card) => !savedIds.has(card.qId));
    return {
        ...savedSession,
        sectionIds: normalizedTarget,
        queue: [...savedSession.queue, ...addedCards],
        sessionInitialLength:
            (savedSession.sessionInitialLength || savedSession.queue.length) +
            addedCards.length,
        updatedAt: Date.now(),
    };
}

function resolveFocusSession(sectionIds, forceNew = false) {
    const normalizedSectionIds = normalizeSectionIds(sectionIds);
    if (forceNew) {
        startNewFocusSession(normalizedSectionIds);
        return null;
    }

    const poolCount = getFocusPoolQuestions(normalizedSectionIds).length;
    const currentResolvedLimit = parseQuestionLimit(
        window.loadFocusQuestionLimit?.() ?? null,
        poolCount,
    );

    const exactSession = loadFocusProgress(normalizedSectionIds);
    if (exactSession) {
        const savedLimit = parseQuestionLimit(
            exactSession.questionLimit ?? null,
            poolCount,
        );
        if (isFocusSessionValid(exactSession) && savedLimit === currentResolvedLimit) {
            applyFocusSession(exactSession);
            return exactSession;
        }
        clearFocusProgress(normalizedSectionIds);
    }

    const allProgress = loadAllFocusProgress();
    const mergeCandidate = Object.values(allProgress)
        .filter((session) => {
            if (!isFocusSessionValid(session)) return false;
            if (
                getFocusSectionKey(session.sectionIds) ===
                getFocusSectionKey(normalizedSectionIds)
            ) {
                return false;
            }
            return normalizeSectionIds(session.sectionIds).every((id) =>
                normalizedSectionIds.includes(id),
            );
        })
        .sort((a, b) => {
            const sectionDiff = b.sectionIds.length - a.sectionIds.length;
            if (sectionDiff !== 0) return sectionDiff;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        })[0];

    if (mergeCandidate) {
        const mergedSession = buildMergedFocusSession(
            mergeCandidate,
            normalizedSectionIds,
        );
        if (mergedSession) {
            applyFocusSession(mergedSession);
            saveFocusProgress();
            return mergedSession;
        }
    }

    startNewFocusSession(normalizedSectionIds);
    return null;
}

function enterFocusMode({ forceNew = false, silent = false } = {}) {
    bindFocusLimitControls();
    const selectedSectionIds = getActiveSectionIds();
    const restorableSession = resolveFocusSession(
        selectedSectionIds,
        forceNew,
    );
    if (foQueue.length === 0) {
        clearFocusProgress(foSectionIds);
        showToast("No sections are selected.");
        return false;
    }
    window.syncSectionFilterSelection?.(foSectionIds);
    resetFocusFooter();
    syncFocusLimitUI(foSectionIds);
    if (!silent && window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    if (!silent) window.scrollTo({ top: 0, behavior: "smooth" });
    renderFocusCard(restorableSession?.currentCard || null, { forceOpen: true });
    return true;
}

function openFocus(forceNew = false) {
    if (window.setMode) {
        window.setMode("focus", { force: forceNew, forceNew });
        return;
    }
    if (enterFocusMode({ forceNew })) {
        window.syncModeDom?.("focus");
    }
}

function onLeaveFocusMode() {
    saveFocusProgress({ isOpen: false });
}

function applyFocusSectionFilter(sectionIds = getActiveSectionIds()) {
    const focusView = getFocusView();
    if (!focusView?.classList.contains("active")) return false;

    const targetSectionIds = normalizeSectionIds(sectionIds);
    if (targetSectionIds.length === 0) return false;

    if (
        getFocusSectionKey(targetSectionIds) ===
            getFocusSectionKey(foSectionIds) &&
        Array.isArray(foQueue) &&
        foQueue.length > 0
    ) {
        if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
        return true;
    }

    saveFocusProgress({ isOpen: false });
    const restorableSession = resolveFocusSession(targetSectionIds, false);
    if (foQueue.length === 0) {
        clearFocusProgress(foSectionIds);
        window.setMode?.("quiz");
        showToast("No questions in the selected sections.");
        return false;
    }
    resetFocusFooter();
    syncFocusLimitUI(foSectionIds);
    if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderFocusCard(restorableSession?.currentCard || null, { forceOpen: true });
    return true;
}

function resetFocusProgress() {
    clearFocusProgress(foSectionIds);
    openFocus(true);
}

function closeFocus() {
    if (window.setMode) {
        window.setMode("quiz");
        return;
    }
    saveFocusProgress({ isOpen: false });
    window.syncModeDom?.("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function restoreFocusSession(session) {
    bindFocusLimitControls();
    applyFocusSession(session);
    window.syncSectionFilterSelection?.(foSectionIds);
    resetFocusFooter();
    syncFocusLimitUI(foSectionIds);
    window.syncModeDom?.("focus");
    if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderFocusCard(session.currentCard || null, { forceOpen: true });
}

function maybeResumeFocusSession() {
    const resumable = Object.values(loadAllFocusProgress())
        .filter(
            (session) => session.isOpen && isFocusSessionValid(session),
        )
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    if (resumable) {
        restoreFocusSession(resumable);
        return true;
    }
    return false;
}

function submitCurrentFocusText() {
    const input = document.getElementById("fo-text-input");
    if (!input) return;
    foSubmitText(
        input.dataset.foQid,
        input.dataset.foKeywords || "",
        input.dataset.foCorrect,
        input.dataset.foAnswerMode || "",
    );
}

function updateFocusProgress() {
    const total = foQueue.length;
    const done = foIndex;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const left = total - done;
    document.getElementById("fo-progress-text").textContent =
        `Question ${Math.min(done + 1, total)} of ${total}`;
    document.getElementById("fo-progress-pct").textContent = pct + "%";
    document.getElementById("fo-progress-fill").style.width = pct + "%";
    document.getElementById("fo-correct-count").textContent =
        `${foCorrect} correct`;
    document.getElementById("fo-wrong-count").textContent =
        `${foWrong} wrong`;
    document.getElementById("fo-left-count").textContent =
        `${Math.max(left, 0)} left`;
}

function setFocusVerdict(verdict) {
    const card = document.querySelector("#focus-view .fo-container");
    if (!card) return;
    if (verdict) card.dataset.verdict = verdict;
    else delete card.dataset.verdict;
}

function renderFocusCard(snapshot = null, { forceOpen = false } = {}) {
    foAnswered = snapshot ? !!snapshot.answered : false;
    setFocusVerdict(null);
    resetFocusFooter();
    updateFocusProgress();

    if (foIndex >= foQueue.length) {
        renderFocusFinal();
        return;
    }

    const q = foQueue[foIndex];
    const body = document.getElementById("fo-body");

    // Shuffle options for radio/checkbox questions
    const opts = [...q.options];
    for (let i = opts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [opts[i], opts[j]] = [opts[j], opts[i]];
    }

    const getOptionLetter = (index) =>
        index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
    let optionsHTML = "";
    if (q.kind === "radio") {
        optionsHTML =
            `<div class="fo-options">` +
            opts
                .map(
                    (o, i) => `
                <button class="fo-option" data-fo-value="${o.value}" data-fo-correct="${q.correctVal}" data-fo-qid="${q.qId}">
                    <span class="fo-option-letter">${getOptionLetter(i)}</span>
                    <span class="fo-option-answer"><span class="answer-ink">${o.html}</span></span>
                </button>`,
                )
                .join("") +
            `</div>`;
    } else if (q.kind === "checkbox") {
        optionsHTML = `
            <div class="fo-options fo-options-multi">
                ${opts
                    .map(
                        (o, i) => `
                    <button class="fo-option fo-option-multi" data-fo-value="${o.value}" data-fo-correct="${q.correctVal}" data-fo-qid="${q.qId}" data-fo-kind="checkbox">
                        <span class="fo-option-letter">${getOptionLetter(i)}</span>
                        <span class="fo-option-answer"><span class="answer-ink">${o.html}</span></span>
                    </button>`,
                    )
                    .join("")}
            </div>
            <button class="fo-submit-text" data-fo-submit-multi="true">Confirm selection</button>
        `;
    } else if (q.kind === "cloze" || q.kind === "word_order") {
        const sourceQuestion = document.getElementById(q.qId);
        let interactiveHTML = "";
        if (sourceQuestion) {
            const clone = sourceQuestion.cloneNode(true);
            clone.querySelector(".question-label")?.remove();
            clone.querySelector(".question-audio")?.remove();
            clone.querySelector(".question-image")?.remove();
            clone.querySelector(".feedback")?.remove();
            clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
            clone.querySelectorAll('input[type="text"]').forEach((el) => (el.value = ""));
            clone.querySelectorAll("select.cloze-select").forEach((el) => (el.value = ""));
            clone.querySelectorAll(".cloze-slot").forEach((slot) => {
                slot.dataset.value = "";
                slot.draggable = false;
                slot.classList.remove("is-filled", "is-active", "correct", "wrong");
                const txt = slot.querySelector(".cloze-slot-text");
                if (txt) txt.textContent = "...";
            });
            clone.querySelectorAll(".cloze-bank-chip").forEach((chip) => {
                chip.classList.remove("is-used");
            });
            clone.querySelectorAll(".cloze-blank-wrap").forEach((wrap) => {
                wrap.classList.remove("is-correct", "is-wrong", "is-unanswered");
                const badge = wrap.querySelector(".cloze-blank-badge");
                if (badge) badge.textContent = "";
                const corr = wrap.querySelector(".cloze-blank-correction");
                if (corr) {
                    corr.hidden = true;
                    corr.textContent = "";
                }
            });
            clone.querySelectorAll(".word-order-item").forEach((item) => {
                const tray = item.querySelector("[data-order-tray]");
                const pool = item.querySelector("[data-order-pool]");
                if (tray && pool) {
                    Array.from(tray.querySelectorAll(".word-order-tile")).forEach((tile) => {
                        tile.classList.remove("tile-correct", "tile-wrong");
                        pool.appendChild(tile);
                    });
                    const ph = tray.querySelector(".word-order-tray-placeholder");
                    if (ph) ph.hidden = false;
                }
                item.classList.remove("is-correct", "is-wrong", "is-unanswered");
                const fb = item.querySelector(".word-order-item-feedback");
                if (fb) {
                    fb.hidden = true;
                    fb.innerHTML = "";
                }
            });
            interactiveHTML = clone.innerHTML;
        }
        optionsHTML = `
            <div class="fo-interactive-card" data-fo-interactive-kind="${q.kind}" data-fo-qid="${q.qId}">
                ${interactiveHTML}
            </div>
            <button class="fo-submit-text" data-fo-submit-interactive="true">Check</button>
        `;
    } else {
        const hint = document
            .getElementById(q.qId)
            ?.querySelector(".text-answer-hint");
        const hintHTML = hint
            ? `<div class="fo-text-hint">${hint.innerHTML}</div>`
            : "";
        optionsHTML = `<div class="fo-text-wrap">
            <input class="fo-text-input" id="fo-text-input" type="text" placeholder="Type your answer..." autocomplete="off" spellcheck="false"
                data-fo-qid="${q.qId}" data-fo-keywords="${(q.keywords || "").replace(/"/g, "&quot;")}" data-fo-correct="${q.correctVal}" data-fo-answer-mode="${(q.answerMode || "").replace(/"/g, "&quot;")}">
            ${hintHTML}
            <button class="fo-submit-text" data-fo-submit="true">Check</button>
        </div>`;
    }

    body.innerHTML = `
        <div class="fo-question-row">
            <span class="fo-question-badge">${foIndex + 1}</span>
            <div class="fo-question-text">${q.labelHTML}</div>
        </div>
        ${q.audioHTML ? `<div class="fo-question-audio">${q.audioHTML}</div>` : ""}
        ${q.imageHTML ? `<div class="fo-question-image">${q.imageHTML}</div>` : ""}
        ${optionsHTML}
        <div class="fo-feedback" id="fo-feedback"></div>
    `;
    window.normalizeQuizMediaUrls?.(body);

    if (snapshot) {
        restoreFocusSnapshot(snapshot);
    }

    const hintEl = document.getElementById("fo-hint");
    if (hintEl && !foAnswered) {
        hintEl.textContent =
            q.kind === "radio"
                ? "1–9 to answer · ← back"
                : q.kind === "checkbox"
                  ? "1–9 to toggle · Enter to check"
                  : q.kind === "cloze" || q.kind === "word_order"
                    ? "Complete the exercise, then click Check"
                    : "Enter to check";
    }

    saveFocusProgress(forceOpen ? { isOpen: true } : {});

    if (q.kind === "text" && !foAnswered) {
        setTimeout(() => {
            const inp = document.getElementById("fo-text-input");
            if (inp) inp.focus();
        }, 50);
    }
}

function foShowFeedback(isCorrect, correctText, qId, extraText = null) {
    if (foAnswered) return;
    foAnswered = true;
    if (isCorrect) foCorrect++;
    else foWrong++;
    updateFocusProgress();

    const fb = document.getElementById("fo-feedback");
    const exp = getExplanation(qId, getAutoExplanationFromFcQuestion(foQueue[foIndex]));
    const correctBlock =
        !isCorrect && correctText
            ? `<div class="fo-correct-answer">Correct answer: ${escapeHtml(correctText)}</div>`
            : "";
    const extraBlock = extraText
        ? `<div class="fo-feedback-partial">${escapeHtml(extraText)}</div>`
        : "";
    const expBlock = exp
        ? `<div class="fo-explanation">${renderExplanationHTML(exp)}</div>`
        : "";

    setFocusVerdict(isCorrect ? "correct" : "wrong");
    fb.className = "fo-feedback active " + (isCorrect ? "correct" : "wrong");
    fb.innerHTML =
        (isCorrect ? "Correct!" : "Incorrect.") +
        extraBlock +
        correctBlock +
        expBlock;
    fb.scrollIntoView({ block: "nearest" });

    document.getElementById("fo-next-btn").disabled = false;
    document.getElementById("fo-hint").textContent = "Press Enter or →";
    document.getElementById("fo-next-btn").focus();
    saveFocusProgress();
}

function foSelectOption(btn, selectedVal, correctVal, qId) {
    if (foAnswered) return;
    const focusView = getFocusView();
    const options = focusView
        ? focusView.querySelectorAll(".fo-option")
        : document.querySelectorAll(".fo-option");
    syncFocusRadioAnswer(qId, selectedVal);
    options.forEach((b) => (b.disabled = true));
    const isCorrect = selectedVal === correctVal;
    btn.classList.add(isCorrect ? "correct" : "wrong");
    if (!isCorrect) {
        options.forEach((b) => {
            if (b.dataset.foValue === correctVal) b.classList.add("correct");
        });
        foQueue.push({ ...foQueue[foIndex] });
    }
    const correctText = foGetCorrectText(qId, correctVal);
    foShowFeedback(isCorrect, isCorrect ? null : correctText, qId);
}

function foToggleMultiOption(btn) {
    if (foAnswered) return;
    btn.classList.toggle("selected");
    saveFocusProgress();
}

function foSubmitMulti(qId, correctVal) {
    if (foAnswered) return;
    const focusView = getFocusView();
    const buttons = Array.from(
        (focusView || document).querySelectorAll(".fo-option"),
    );
    const selectedValues = buttons
        .filter((btn) => btn.classList.contains("selected"))
        .map((btn) => btn.dataset.foValue);
    if (selectedValues.length === 0) return;

    const correctValues = parseMultiAnswerValues(correctVal);
    const isCorrect =
        selectedValues.length === correctValues.length &&
        selectedValues.every((value) => correctValues.includes(value));
    const partialText = getPartialMultiAnswerText(selectedValues, correctValues);

    syncFocusCheckboxAnswer(qId, selectedValues);
    buttons.forEach((btn) => {
        btn.disabled = true;
        const value = btn.dataset.foValue;
        const shouldBeSelected = correctValues.includes(value);
        const isSelected = selectedValues.includes(value);
        if (shouldBeSelected) btn.classList.add("correct");
        if (shouldBeSelected && !isSelected) btn.classList.add("partial-correct");
        if (isSelected && !shouldBeSelected) btn.classList.add("wrong");
    });
    if (!isCorrect) {
        foQueue.push({ ...foQueue[foIndex] });
    }
    const correctText = foGetCorrectText(qId, correctVal);
    foShowFeedback(
        isCorrect,
        isCorrect ? null : correctText,
        qId,
        partialText,
    );
}

function foGetCorrectText(qId, correctVal) {
    const q = foQueue[foIndex];
    if (!q) return correctVal;
    const values = parseMultiAnswerValues(correctVal);
    const matches = q.options.filter((o) => values.includes(o.value));
    if (matches.length > 0) {
        return matches
            .map((opt) => {
                const tmp = document.createElement("div");
                tmp.innerHTML = opt.html;
                return tmp.textContent.trim().substring(0, 120);
            })
            .join(" / ");
    }
    return correctVal;
}

function foSubmitInteractive(qId, kind) {
    if (foAnswered) return;
    const focusView = getFocusView();
    const card = (focusView || document).querySelector(".fo-interactive-card");
    if (!card) return;
    const res =
        kind === "word_order"
            ? window.evaluateWordOrderContainer?.(card)
            : window.evaluateClozeContainer?.(card);
    if (!res) return;

    card.dataset.locked = "true";
    card.querySelectorAll("input, select, button").forEach((el) => {
        el.disabled = true;
    });
    const submitBtn = (focusView || document).querySelector(
        "[data-fo-submit-interactive]",
    );
    if (submitBtn) submitBtn.disabled = true;

    const isCorrect = res.isFullyCorrect;
    if (!isCorrect) {
        foQueue.push({ ...foQueue[foIndex] });
    }
    const extraText = isCorrect
        ? null
        : `${res.score} / ${res.total} correct`;
    foShowFeedback(isCorrect, null, qId, extraText);
}

function foSubmitText(qId, keywords, correctVal, answerMode = null) {
    if (foAnswered) return;
    const inp = document.getElementById("fo-text-input");
    if (!inp) return;
    const userVal = inp.value.trim().toLowerCase();
    if (!userVal) {
        inp.focus();
        return;
    }

    let isCorrect = false;
    let partialText = null;
    if (keywords) {
        const evaluation = evaluateTextKeywordAnswer(userVal, keywords, answerMode);
        isCorrect = evaluation.isCorrect;
        partialText = getPartialTextKeywordAnswerText(
            evaluation.matchedCount,
            evaluation.totalCount,
        );
    } else if (correctVal !== "text") {
        isCorrect = userVal === correctVal.toLowerCase();
    }

    syncFocusTextAnswer(qId, inp.value);
    inp.classList.add(isCorrect ? "correct" : "wrong");
    inp.disabled = true;

    const accepted = keywords
        ? parseTextKeywords(keywords)
        : correctVal !== "text"
          ? [correctVal]
          : [];
    const correctText = accepted.length ? accepted.join(" / ") : null;
    if (!isCorrect) {
        foQueue.push({ ...foQueue[foIndex] });
    }
    foShowFeedback(
        isCorrect,
        isCorrect ? null : correctText,
        qId,
        partialText,
    );
}

function withFocusCardTransition(update, direction = "forward") {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!document.startViewTransition || reduceMotion) {
        update();
        return;
    }
    root.classList.add("vt-card");
    root.classList.toggle("vt-card-back", direction === "back");
    const transition = document.startViewTransition(update);
    transition.finished.finally(() =>
        root.classList.remove("vt-card", "vt-card-back"),
    );
}

function foNext() {
    withFocusCardTransition(() => {
        foIndex++;
        if (foIndex >= foQueue.length) {
            renderFocusFinal();
            return;
        }
        renderFocusCard();
    });
}

function foPrev() {
    if (foIndex <= 0) return;
    withFocusCardTransition(() => {
        foIndex--;
        renderFocusCard();
    }, "back");
}

function handleFocusKey(e, { isTyping, target } = {}) {
    const focusView = getFocusView();
    if (!focusView || !focusView.classList.contains("active")) return false;

    const currentCard = foQueue[foIndex];
    if (e.key === "Escape") {
        const drawer = document.getElementById("fo-limit-drawer");
        if (drawer && !drawer.hidden) {
            setFocusLimitDrawerOpen(false);
            return true;
        }
        closeFocus();
        return true;
    }
    if (isTyping && e.key === "Enter" && !foAnswered && target?.id === "fo-text-input") {
        e.preventDefault();
        submitCurrentFocusText();
        return true;
    }
    if (isTyping) return false;
    if (
        (e.key === " " || e.key === "Enter") &&
        target?.closest?.('button, a, [role="button"]')
    ) {
        return false;
    }
    if (
        !isTyping &&
        e.key === "Enter" &&
        !foAnswered &&
        currentCard &&
        currentCard.kind === "checkbox"
    ) {
        e.preventDefault();
        foSubmitMulti(currentCard.qId, currentCard.correctVal);
        return true;
    }
    if (!isTyping && e.key === "ArrowLeft") {
        e.preventDefault();
        foPrev();
        return true;
    }
    if ((e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") && foAnswered) {
        e.preventDefault();
        foNext();
        return true;
    }
    if (!isTyping && /^[1-9]$/.test(e.key) && !foAnswered) {
        const index = Number(e.key) - 1;
        const option = focusView.querySelectorAll(".fo-option")[index];
        if (option) {
            e.preventDefault();
            option.click();
            return true;
        }
    }
    return false;
}

function renderFocusFinal() {
    const total = foQueue.length;
    const pct = total > 0 ? Math.round((foCorrect / total) * 100) : 0;
    const extraRetries = Math.max(total - foSessionInitialLength, 0);
    const { message, tier } = getGradeTier(pct);
    setFocusVerdict(null);

    document.getElementById("fo-body").innerHTML = `
        <div class="fo-final" data-tier="${tier}">
            ${renderGradeCircle(pct)}
            <div class="result-message">${message}</div>
            <div class="fo-final-detail">
                <strong>${foCorrect} / ${total}</strong> &nbsp;·&nbsp; ${foCorrect} correct, ${foWrong} wrong
            </div>
            <div class="fo-final-detail">
                ${extraRetries > 0 ? `Extra returned questions: ${extraRetries}` : "No extra returned questions"}
            </div>
            <div class="fo-final-actions">
                <button class="fo-btn fo-btn-next" data-fo-action="restart">Restart (shuffle)</button>
                <button class="fo-btn fo-btn-end" data-fo-action="close">Close</button>
            </div>
        </div>`;
    countUpPercent(
        document.querySelector("#fo-body .result-percent-value"),
        pct,
    );
    document.getElementById("fo-footer").style.display = "none";
    document.getElementById("fo-progress-fill").style.width = "100%";
    document.getElementById("fo-progress-text").textContent =
        `Done! ${total} of ${total}`;
    document.getElementById("fo-progress-pct").textContent = "100%";
    document.getElementById("fo-left-count").textContent = "0 left";
    clearFocusProgress(foSectionIds);
}

Object.assign(window, {
    getActiveSectionIds,
    getFocusPoolQuestions,
    buildFocusQueue,
    syncFocusLimitUI,
    applyFocusQuestionLimit,
    startNewFocusSession,
    buildMergedFocusSession,
    resolveFocusSession,
    enterFocusMode,
    openFocus,
    onLeaveFocusMode,
    applyFocusSectionFilter,
    resetFocusProgress,
    closeFocus,
    restoreFocusSession,
    maybeResumeFocusSession,
    submitCurrentFocusText,
    updateFocusProgress,
    renderFocusCard,
    foShowFeedback,
    foSelectOption,
    foToggleMultiOption,
    foSubmitMulti,
    foGetCorrectText,
    foSubmitInteractive,
    foSubmitText,
    foNext,
    foPrev,
    handleFocusKey,
    renderFocusFinal,
});

export {
    getActiveSectionIds,
    getFocusPoolQuestions,
    buildFocusQueue,
    syncFocusLimitUI,
    applyFocusQuestionLimit,
    startNewFocusSession,
    buildMergedFocusSession,
    resolveFocusSession,
    enterFocusMode,
    openFocus,
    onLeaveFocusMode,
    applyFocusSectionFilter,
    resetFocusProgress,
    closeFocus,
    restoreFocusSession,
    maybeResumeFocusSession,
    submitCurrentFocusText,
    updateFocusProgress,
    renderFocusCard,
    foShowFeedback,
    foSelectOption,
    foToggleMultiOption,
    foSubmitMulti,
    foGetCorrectText,
    foSubmitInteractive,
    foSubmitText,
    foNext,
    foPrev,
    handleFocusKey,
    renderFocusFinal,
};
