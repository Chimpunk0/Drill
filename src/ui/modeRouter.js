// Unified mode router for Drill's three study modes: quiz, focus, flashcards.

const VALID_MODES = new Set(["quiz", "focus", "flashcards"]);

function getLastModeStorageKey() {
    const base =
        window.QUIZ_STORAGE_KEY ||
        `vba_kviz_answers_${window.QUIZ_SET_ID || "default"}`;
    return `${base}_last_mode`;
}

function loadLastMode() {
    try {
        const stored = localStorage.getItem(getLastModeStorageKey());
        if (stored && VALID_MODES.has(stored)) return stored;
    } catch (e) {}
    return null;
}

function saveLastMode(mode) {
    if (!VALID_MODES.has(mode)) return;
    try {
        localStorage.setItem(getLastModeStorageKey(), mode);
    } catch (e) {}
}

function getCurrentMode() {
    const raw = document.body?.dataset?.mode;
    return VALID_MODES.has(raw) ? raw : "quiz";
}

function syncModeDom(mode) {
    const activeMode = VALID_MODES.has(mode) ? mode : "quiz";
    const normalView = document.getElementById("normal-mode-view");
    const focusView = document.getElementById("focus-view");
    const srsView = document.getElementById("srs-view");

    if (normalView) {
        normalView.classList.toggle("hidden", activeMode !== "quiz");
    }
    if (focusView) {
        const isFocus = activeMode === "focus";
        focusView.classList.toggle("active", isFocus);
        focusView.setAttribute("aria-hidden", isFocus ? "false" : "true");
    }
    if (srsView) {
        const isSrs = activeMode === "flashcards";
        srsView.classList.toggle("active", isSrs);
        srsView.setAttribute("aria-hidden", isSrs ? "false" : "true");
    }

    if (document.body?.dataset) {
        document.body.dataset.mode = activeMode;
    }

    const buttons = [
        ["mode-quiz-btn", "quiz"],
        ["mode-focus-btn", "focus"],
        ["mode-flashcards-btn", "flashcards"],
    ];
    buttons.forEach(([id, btnMode]) => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.setAttribute("aria-pressed", activeMode === btnMode ? "true" : "false");
        }
    });
}

function setMode(targetMode, options = {}) {
    const nextMode = VALID_MODES.has(targetMode) ? targetMode : "quiz";
    const prevMode = getCurrentMode();

    if (prevMode === nextMode && !options.force) {
        syncModeDom(nextMode);
        return true;
    }

    // Leave outgoing mode cleanly before entering next mode.
    if (prevMode === "focus" && nextMode !== "focus") {
        window.onLeaveFocusMode?.();
    }
    if (prevMode === "flashcards" && nextMode !== "flashcards") {
        window.onLeaveSrsMode?.();
    }

    if (nextMode === "focus") {
        const opened = window.enterFocusMode?.(options);
        if (opened === false) {
            // Focus could not open (e.g. no sections selected); stay on quiz.
            syncModeDom("quiz");
            saveLastMode("quiz");
            return false;
        }
        syncModeDom("focus");
        saveLastMode("focus");
        return true;
    }

    if (nextMode === "flashcards") {
        const opened = window.enterSrsMode?.(options);
        if (opened === false) {
            syncModeDom("quiz");
            saveLastMode("quiz");
            return false;
        }
        syncModeDom("flashcards");
        saveLastMode("flashcards");
        return true;
    }

    syncModeDom("quiz");
    saveLastMode("quiz");
    if (!options.silent) {
        window.scrollTo?.({ top: 0, behavior: "smooth" });
    }
    return true;
}

function resumeLastMode() {
    const lastMode = loadLastMode();
    if (lastMode === "flashcards") {
        setMode("flashcards", { force: true, silent: true });
        return;
    }
    if (lastMode === "focus") {
        setMode("focus", { force: true, silent: true });
        return;
    }
    if (lastMode === "quiz") {
        syncModeDom("quiz");
        return;
    }
    // No drill_last_mode yet: check legacy focus session with isOpen: true.
    const resumed = window.maybeResumeFocusSession?.();
    if (!resumed) {
        syncModeDom("quiz");
    }
}

Object.assign(window, {
    getCurrentMode,
    syncModeDom,
    setMode,
    loadLastMode,
    saveLastMode,
    resumeLastMode,
});

export {
    VALID_MODES,
    getCurrentMode,
    syncModeDom,
    setMode,
    loadLastMode,
    saveLastMode,
    resumeLastMode,
};
