// ─── Centralized application state ───────────────────────────────────────
const state = {
    explanations: {},
    saveIndicatorTimer: null,
    practiceMode: false,
    incorrectQuestionIds: [],
    sidebarVisible: window.innerWidth > 768,
    rightSidebarVisible: false,
    capturingShortcut: false,
    focus: {
        queue: [],
        index: 0,
        correct: 0,
        wrong: 0,
        answered: false,
        sessionInitialLength: 0,
        sectionIds: [],
    },
};

Object.defineProperties(window, {
    EXPLANATIONS: {
        get: () => state.explanations,
        set: (value) => (state.explanations = value),
    },
    saveIndicatorTimer: {
        get: () => state.saveIndicatorTimer,
        set: (value) => (state.saveIndicatorTimer = value),
    },
    practiceMode: {
        get: () => state.practiceMode,
        set: (value) => (state.practiceMode = value),
    },
    incorrectQuestionIds: {
        get: () => state.incorrectQuestionIds,
        set: (value) => (state.incorrectQuestionIds = value),
    },
    sidebarVisible: {
        get: () => state.sidebarVisible,
        set: (value) => (state.sidebarVisible = value),
    },
    rightSidebarVisible: {
        get: () => state.rightSidebarVisible,
        set: (value) => (state.rightSidebarVisible = value),
    },
    capturingShortcut: {
        get: () => state.capturingShortcut,
        set: (value) => (state.capturingShortcut = value),
    },
    foQueue: {
        get: () => state.focus.queue,
        set: (value) => (state.focus.queue = value),
    },
    foIndex: {
        get: () => state.focus.index,
        set: (value) => (state.focus.index = value),
    },
    foCorrect: {
        get: () => state.focus.correct,
        set: (value) => (state.focus.correct = value),
    },
    foWrong: {
        get: () => state.focus.wrong,
        set: (value) => (state.focus.wrong = value),
    },
    foAnswered: {
        get: () => state.focus.answered,
        set: (value) => (state.focus.answered = value),
    },
    foSessionInitialLength: {
        get: () => state.focus.sessionInitialLength,
        set: (value) => (state.focus.sessionInitialLength = value),
    },
    foSectionIds: {
        get: () => state.focus.sectionIds,
        set: (value) => (state.focus.sectionIds = value),
    },
});

export { state };
