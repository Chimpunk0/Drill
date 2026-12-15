const UI_STRINGS = {
    commands: {
        toggleSidebar: "Toggle left sidebar",
        toggleStructure: "Toggle quiz structure",
        toggleTheme: "Toggle light / dark mode",
        editor: "Edit quiz set",
        evaluate: "Evaluate quiz",
        clear: "Clear answers",
        quiz: "Switch to quiz mode",
        focus: "Start focus mode",
        flashcards: "Start flashcards (spaced repetition)",
        practiceWrong: "Practice mistakes",
        reviewWrong: "Review mistakes",
        shortcuts: "Shortcut settings",
    },
    shortcuts: {
        capturePrompt: "Press the new keyboard shortcut.",
        saved: "Shortcut saved.",
    },
    navigation: {
        sectionFallback: (index) => `Section ${index + 1}`,
        questionFallback: (index) => `Question ${index + 1}`,
    },
    filter: {
        allSections: "Showing all sections",
        filteredSections: (visible, total) =>
            `Filtered: ${visible} of ${total} sections`,
        emptySelection: "Select at least one section.",
    },
};

export { UI_STRINGS };
