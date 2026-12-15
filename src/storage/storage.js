// ─── localStorage (oddelené per set, ak nepoužijete QUIZ_STORAGE_KEY) ────
const STORAGE_KEY =
    window.QUIZ_STORAGE_KEY ||
    `vba_kviz_answers_${window.QUIZ_SET_ID || "default"}`;
const WRONG_STORAGE_KEY = `${STORAGE_KEY}_wrong_answers`;
const FOCUS_STORAGE_KEY = `${STORAGE_KEY}_focus`;
const FOCUS_LIMIT_STORAGE_KEY = `${STORAGE_KEY}_focus_limit`;
const LEGACY_FOCUS_STORAGE_KEY = `${STORAGE_KEY}_flashcards`;

function loadFocusQuestionLimit() {
    try {
        const raw = localStorage.getItem(FOCUS_LIMIT_STORAGE_KEY);
        if (!raw) return null;
        const n = Math.floor(Number(raw));
        return Number.isFinite(n) && n > 0 ? n : null;
    } catch (e) {
        return null;
    }
}

function saveFocusQuestionLimit(limit) {
    try {
        if (limit === null || limit === undefined || limit <= 0) {
            localStorage.removeItem(FOCUS_LIMIT_STORAGE_KEY);
            return;
        }
        localStorage.setItem(FOCUS_LIMIT_STORAGE_KEY, String(Math.floor(limit)));
    } catch (e) {}
}

function migrateLegacyFocusStorage() {
    try {
        const legacyRaw = localStorage.getItem(LEGACY_FOCUS_STORAGE_KEY);
        if (legacyRaw === null) return false;
        if (localStorage.getItem(FOCUS_STORAGE_KEY) === null) {
            localStorage.setItem(FOCUS_STORAGE_KEY, legacyRaw);
        }
        localStorage.removeItem(LEGACY_FOCUS_STORAGE_KEY);
        return true;
    } catch (e) {
        return false;
    }
}

function saveAnswers() {
    const answersState = {};
    const mount = document.getElementById("quiz-sections-mount");
    if (!mount) return;
    mount.querySelectorAll('input[type="radio"]:checked')
        .forEach((r) => {
            answersState["r_" + r.name] = r.value;
        });
    mount.querySelectorAll('input[type="checkbox"]')
        .forEach((cb) => {
            if (!answersState["c_" + cb.name]) answersState["c_" + cb.name] = [];
            if (cb.checked) answersState["c_" + cb.name].push(cb.value);
        });
    mount.querySelectorAll('input[type="text"]')
        .forEach((inp) => {
            if (inp.value) answersState["t_" + inp.id] = inp.value;
        });
    mount.querySelectorAll("select.cloze-select")
        .forEach((sel) => {
            if (sel.value) answersState["s_" + sel.id] = sel.value;
        });
    mount.querySelectorAll(".cloze-slot")
        .forEach((slot) => {
            const val = (slot.dataset.value || "").trim();
            if (val) answersState["b_" + slot.id] = val;
        });
    mount.querySelectorAll(".word-order-item")
        .forEach((item) => {
            const indices = window.getWordOrderItemIndices?.(item) || [];
            if (indices.length > 0) answersState["w_" + item.id] = indices;
        });
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(answersState));
        updateSaveIndicator("Saved");
    } catch (e) {}
}

function updateSaveIndicator(status) {
    const el = document.getElementById("storage-info");
    if (!el) return;
    const now = new Date();
    el.textContent = `${status} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    el.classList.add("storage-info-active");
    clearTimeout(saveIndicatorTimer);
    saveIndicatorTimer = setTimeout(() => {
        el.classList.remove("storage-info-active");
    }, 1200);
}

function loadWrongAnswerIds() {
    try {
        const raw = localStorage.getItem(WRONG_STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

function saveWrongAnswerIds(ids) {
    const unique = Array.from(new Set(ids)).filter(Boolean);
    try {
        localStorage.setItem(WRONG_STORAGE_KEY, JSON.stringify(unique));
    } catch (e) {}
    incorrectQuestionIds = unique;
    updateWrongAnswerControls();
}

function clearWrongAnswerHistory() {
    try {
        localStorage.removeItem(WRONG_STORAGE_KEY);
    } catch (e) {}
    incorrectQuestionIds = [];
    updateWrongAnswerControls();
    exitPracticeMode();
}

function updateWrongAnswerControls() {
    const ids = incorrectQuestionIds.length
        ? incorrectQuestionIds
        : loadWrongAnswerIds();
    const hasWrong = ids.length > 0;
    const practiceBtn = document.getElementById("practice-btn");
    const reviewBtn = document.getElementById("review-wrong-btn");
    const clearBtn = document.getElementById("clear-wrong-btn");
    if (practiceBtn) practiceBtn.style.display = hasWrong ? "inline-flex" : "none";
    if (reviewBtn) reviewBtn.style.display = hasWrong ? "inline-flex" : "none";
    if (clearBtn) clearBtn.style.display = hasWrong ? "inline-flex" : "none";
}

function loadAnswers() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        Object.entries(saved).forEach(([key, val]) => {
            if (key.startsWith("r_")) {
                const name = key.slice(2);
                const radio = document.querySelector(
                    `input[name="${name}"][value="${val}"]`,
                );
                if (radio) radio.checked = true;
            } else if (key.startsWith("c_")) {
                const name = key.slice(2);
                const values = Array.isArray(val) ? val : [];
                document
                    .querySelectorAll(`input[type="checkbox"][name="${name}"]`)
                    .forEach((cb) => {
                        cb.checked = values.includes(cb.value);
                    });
            } else if (key.startsWith("t_")) {
                const id = key.slice(2);
                const textInput = document.getElementById(id);
                if (textInput && textInput.type === "text")
                    textInput.value = val;
            } else if (key.startsWith("s_")) {
                const id = key.slice(2);
                const selectEl = document.getElementById(id);
                if (selectEl && selectEl.tagName === "SELECT")
                    selectEl.value = val;
            } else if (key.startsWith("b_")) {
                const id = key.slice(2);
                const slotEl = document.getElementById(id);
                if (slotEl && slotEl.classList.contains("cloze-slot")) {
                    window.setClozeSlotValue?.(slotEl, val, { silent: true });
                }
            } else if (key.startsWith("w_")) {
                const id = key.slice(2);
                const itemEl = document.getElementById(id);
                if (itemEl && itemEl.classList.contains("word-order-item")) {
                    window.setWordOrderItemIndices?.(itemEl, val, { silent: true });
                }
            }
        });
    } catch (e) {}
}

function clearStorage() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
}

function getSavedAnswersSnapshot() {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
        return null;
    }
}

function restoreSavedAnswersSnapshot(raw) {
    try {
        if (raw === null) {
            localStorage.removeItem(STORAGE_KEY);
        } else {
            localStorage.setItem(STORAGE_KEY, raw);
        }
    } catch (e) {}
    loadAnswers();
    updateQuizProgress();
}

function normalizeSectionIds(sectionIds) {
    return Array.from(new Set(sectionIds || [])).sort();
}

function getFocusSectionKey(sectionIds = foSectionIds) {
    return normalizeSectionIds(sectionIds).join("|");
}

function loadAllFocusProgress() {
    migrateLegacyFocusStorage();
    try {
        const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
        return {};
    }
}

function saveAllFocusProgress(progressMap) {
    try {
        const keys = Object.keys(progressMap || {});
        if (keys.length === 0) {
            localStorage.removeItem(FOCUS_STORAGE_KEY);
            return;
        }
        localStorage.setItem(
            FOCUS_STORAGE_KEY,
            JSON.stringify(progressMap),
        );
    } catch (e) {}
}

function loadFocusProgress(sectionIds = foSectionIds) {
    const allProgress = loadAllFocusProgress();
    return allProgress[getFocusSectionKey(sectionIds)] || null;
}

function clearFocusProgress(sectionIds = foSectionIds) {
    const allProgress = loadAllFocusProgress();
    const key = getFocusSectionKey(sectionIds);
    if (!key) {
        saveAllFocusProgress({});
        return;
    }
    delete allProgress[key];
    saveAllFocusProgress(allProgress);
}

function buildFocusSnapshot() {
    const current = foQueue[foIndex];
    if (!current) return null;
    const focusView = document.getElementById("focus-view");
    const snapshot = {
        qId: current.qId,
        kind: current.kind,
        answered: foAnswered,
        nextEnabled: !document.getElementById("fo-next-btn")?.disabled,
        hintText: document.getElementById("fo-hint")?.textContent || "",
        feedbackClassName:
            document.getElementById("fo-feedback")?.className || "fo-feedback",
        feedbackHTML: document.getElementById("fo-feedback")?.innerHTML || "",
    };
    if (current.kind === "cloze" || current.kind === "word_order") {
        return snapshot;
    }
    if (current.kind === "text") {
        const input = document.getElementById("fo-text-input");
        snapshot.inputValue = input ? input.value : "";
        snapshot.inputDisabled = !!input?.disabled;
        snapshot.inputIsCorrect = !!input?.classList.contains("correct");
        snapshot.inputIsWrong = !!input?.classList.contains("wrong");
        return snapshot;
    }
    snapshot.optionStates = Array.from(
        (focusView || document).querySelectorAll(".fo-option"),
    ).map((btn) => ({
        value: btn.dataset.foValue,
        disabled: btn.disabled,
        selected: btn.classList.contains("selected"),
        correct: btn.classList.contains("correct"),
        wrong: btn.classList.contains("wrong"),
        partialCorrect: btn.classList.contains("partial-correct"),
    }));
    return snapshot;
}

function saveFocusProgress(options = {}) {
    if (
        !Array.isArray(foSectionIds) ||
        foSectionIds.length === 0 ||
        !Array.isArray(foQueue) ||
        foQueue.length === 0 ||
        foIndex >= foQueue.length
    ) {
        clearFocusProgress(foSectionIds);
        return;
    }
    const allProgress = loadAllFocusProgress();
    const key = getFocusSectionKey(foSectionIds);
    const resolvedIsOpen =
        typeof options?.isOpen === "boolean"
            ? options.isOpen
            : !!document
                  .getElementById("focus-view")
                  ?.classList.contains("active");
    const payload = {
        sectionIds: normalizeSectionIds(foSectionIds),
        queue: foQueue,
        index: foIndex,
        correct: foCorrect,
        wrong: foWrong,
        answered: foAnswered,
        sessionInitialLength: foSessionInitialLength,
        questionLimit: loadFocusQuestionLimit(),
        isOpen: resolvedIsOpen,
        currentCard: buildFocusSnapshot(),
        updatedAt: Date.now(),
    };
    allProgress[key] = payload;
    saveAllFocusProgress(allProgress);
}

function isFocusSessionValid(session) {
    if (!session || !Array.isArray(session.queue) || session.queue.length === 0) {
        return false;
    }
    if (
        !Array.isArray(session.sectionIds) ||
        session.sectionIds.length === 0
    ) {
        return false;
    }
    if (
        typeof session.index !== "number" ||
        session.index < 0 ||
        session.index > session.queue.length
    ) {
        return false;
    }
    return session.queue.every(
        (card) =>
            card &&
            typeof card.qId === "string" &&
            document.getElementById(card.qId),
    );
}

function refreshFocusCardFromDom(card) {
    const questionEl = document.getElementById(card.qId);
    if (!questionEl) return card;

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
    const refreshed = {
        ...card,
        correctVal: questionEl.getAttribute("data-answer"),
        keywords: questionEl.getAttribute("data-keywords"),
        answerMode: questionEl.getAttribute("data-answer-mode"),
        kind,
        labelHTML: labelEl ? labelEl.innerHTML : card.labelHTML || "",
        audioHTML: audioEl ? audioEl.outerHTML : card.audioHTML || "",
        imageHTML: imageEl ? imageEl.outerHTML : card.imageHTML || "",
    };

    if (refreshed.kind === "radio" || refreshed.kind === "checkbox") {
        refreshed.options = Array.from(
            questionEl.querySelectorAll(".option"),
        ).map((optionEl) => {
            const input = optionEl.querySelector(
                'input[type="radio"], input[type="checkbox"]',
            );
            const label = optionEl.querySelector("span");
            return input && label
                ? { value: input.value, html: label.innerHTML }
                : null;
        }).filter(Boolean);
    } else {
        refreshed.options = [];
    }

    return refreshed;
}

function applyFocusSession(session) {
    foSectionIds = normalizeSectionIds(session.sectionIds);
    foQueue = session.queue.map(refreshFocusCardFromDom);
    foIndex = session.index;
    foCorrect = session.correct || 0;
    foWrong = session.wrong || 0;
    foAnswered = !!session.answered;
    foSessionInitialLength =
        session.sessionInitialLength || session.queue.length;
}

function restoreFocusSnapshot(snapshot) {
    if (!snapshot || snapshot.qId !== foQueue[foIndex]?.qId) return;
    const focusView = document.getElementById("focus-view");
    const nextBtn = document.getElementById("fo-next-btn");
    const hint = document.getElementById("fo-hint");
    const feedback = document.getElementById("fo-feedback");
    if (nextBtn) nextBtn.disabled = !snapshot.nextEnabled;
    if (hint) hint.textContent = snapshot.hintText || "";
    if (feedback) {
        feedback.className = snapshot.feedbackClassName || "fo-feedback";
        feedback.innerHTML = snapshot.feedbackHTML || "";
    }
    if (snapshot.kind === "text") {
        const input = document.getElementById("fo-text-input");
        if (!input) return;
        input.value = snapshot.inputValue || "";
        input.disabled = !!snapshot.inputDisabled;
        input.classList.toggle("correct", !!snapshot.inputIsCorrect);
        input.classList.toggle("wrong", !!snapshot.inputIsWrong);
        return;
    }
    (snapshot.optionStates || []).forEach((optionState) => {
        const btn = (focusView || document).querySelector(
            `.fo-option[data-fo-value="${optionState.value}"]`,
        );
        if (!btn) return;
        btn.disabled = !!optionState.disabled;
        btn.classList.toggle("selected", !!optionState.selected);
        btn.classList.toggle("correct", !!optionState.correct);
        btn.classList.toggle("wrong", !!optionState.wrong);
        btn.classList.toggle(
            "partial-correct",
            !!optionState.partialCorrect,
        );
    });
}

function syncFocusRadioAnswer(qId, value) {
    const radio = document.querySelector(
        `input[name="${qId}"][value="${value}"]`,
    );
    if (!radio) return;
    radio.checked = true;
    saveAnswers();
}

function syncFocusTextAnswer(qId, value) {
    const input = document.getElementById(`${qId}-input`);
    if (!input || input.type !== "text") return;
    input.value = value;
    saveAnswers();
}

function syncFocusCheckboxAnswer(qId, values) {
    const selected = new Set(values);
    document
        .querySelectorAll(`input[type="checkbox"][name="${qId}"]`)
        .forEach((cb) => {
            cb.checked = selected.has(cb.value);
        });
    saveAnswers();
}

function resetFocusFooter() {
    const footer = document.getElementById("fo-footer");
    const nextBtn = document.getElementById("fo-next-btn");
    const hint = document.getElementById("fo-hint");
    if (footer) footer.style.display = "flex";
    if (nextBtn) nextBtn.disabled = true;
    if (hint) hint.textContent = "";
}

Object.assign(window, {
    STORAGE_KEY,
    migrateLegacyFocusStorage,
    loadFocusQuestionLimit,
    saveFocusQuestionLimit,
    saveAnswers,
    updateSaveIndicator,
    loadWrongAnswerIds,
    saveWrongAnswerIds,
    clearWrongAnswerHistory,
    updateWrongAnswerControls,
    loadAnswers,
    clearStorage,
    getSavedAnswersSnapshot,
    restoreSavedAnswersSnapshot,
    normalizeSectionIds,
    getFocusSectionKey,
    loadAllFocusProgress,
    saveAllFocusProgress,
    loadFocusProgress,
    clearFocusProgress,
    buildFocusSnapshot,
    saveFocusProgress,
    isFocusSessionValid,
    refreshFocusCardFromDom,
    applyFocusSession,
    restoreFocusSnapshot,
    syncFocusRadioAnswer,
    syncFocusTextAnswer,
    syncFocusCheckboxAnswer,
    resetFocusFooter,
});

export {
    STORAGE_KEY,
    FOCUS_STORAGE_KEY,
    FOCUS_LIMIT_STORAGE_KEY,
    LEGACY_FOCUS_STORAGE_KEY,
    migrateLegacyFocusStorage,
    loadFocusQuestionLimit,
    saveFocusQuestionLimit,
    saveAnswers,
    updateSaveIndicator,
    loadWrongAnswerIds,
    saveWrongAnswerIds,
    clearWrongAnswerHistory,
    updateWrongAnswerControls,
    loadAnswers,
    clearStorage,
    getSavedAnswersSnapshot,
    restoreSavedAnswersSnapshot,
    normalizeSectionIds,
    getFocusSectionKey,
    loadAllFocusProgress,
    saveAllFocusProgress,
    loadFocusProgress,
    clearFocusProgress,
    buildFocusSnapshot,
    saveFocusProgress,
    isFocusSessionValid,
    refreshFocusCardFromDom,
    applyFocusSession,
    restoreFocusSnapshot,
    syncFocusRadioAnswer,
    syncFocusTextAnswer,
    syncFocusCheckboxAnswer,
    resetFocusFooter,
};
