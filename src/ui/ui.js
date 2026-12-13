import {
    closeShortcutSettings,
    formatShortcut,
    getDefaultSidebarShortcut,
    getSidebarShortcut,
    openShortcutSettings,
    saveSidebarShortcut,
    shortcutMatches,
    startShortcutCapture,
    updateSidebarShortcutLabel,
} from "./shortcuts.js";
import {
    initResponsiveSidebar,
    toggleRightSidebar,
    toggleSidebar,
    updateRightSidebarAvailability,
} from "./sidebars.js";
import {
    closeCommandPalette,
    isCommandPaletteOpen,
    openCommandPalette,
    renderCommandPalette,
    runCommand,
    runFirstVisibleCommand,
} from "./commandPalette.js";
import {
    applySectionFilter,
    selectAllSections,
    syncSectionFilterSelection,
    toggleFilter,
    toggleQuizSetSelector,
} from "./sectionFilter.js";
import { generateTreeNav, handleScroll } from "./treeNav.js";

initResponsiveSidebar();

function snapshotHasAnswers(snapshot) {
    if (!snapshot) return false;
    try {
        return Object.values(JSON.parse(snapshot)).some(
            (v) =>
                (typeof v === "string" && v.length > 0) ||
                (Array.isArray(v) && v.length > 0),
        );
    } catch (e) {
        return false;
    }
}

function clearAnswersWithUndo(message = "Answers cleared.") {
    const snapshot = window.getSavedAnswersSnapshot?.();
    window.clearQuiz?.();
    if (snapshotHasAnswers(snapshot)) {
        showToast(message, {
            action: {
                label: "Undo",
                onClick: () => window.restoreSavedAnswersSnapshot?.(snapshot),
            },
        });
    }
}

function bindUiEvents() {
    const bind = (id, event, handler) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, handler);
    };

    bind("theme-toggle", "click", () => window.toggleTheme?.());
    bind("shortcut-settings-btn", "click", openShortcutSettings);
    bind("close-sidebar-btn", "click", toggleSidebar);
    bind("quiz-set-selector-header", "click", toggleQuizSetSelector);
    bind("filter-header", "click", toggleFilter);
    bind("select-all-sections-btn", "click", () => selectAllSections(true));
    bind("select-no-sections-btn", "click", () => selectAllSections(false));
    bind("apply-filter-btn", "click", () =>
        applySectionFilter({ announce: true }),
    );
    const flashcardsActive = () =>
        document.getElementById("flashcard-view")?.classList.contains("active");
    bind("open-flashcards-btn", "click", () => {
        if (!flashcardsActive()) window.openFlashcards?.();
    });
    bind("mode-quiz-btn", "click", () => {
        if (flashcardsActive()) window.closeFlashcards?.();
    });
    bind("sidebar-open-editor-btn", "click", () => {
        if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
        window.openQuizEditor?.();
    });
    bind("sidebar-open-sources-btn", "click", () => {
        if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
        window.openSourceSettings?.();
    });
    bind("sidebar-overlay", "click", toggleSidebar);

    bind("right-sidebar-toggle", "click", toggleRightSidebar);
    bind("close-right-sidebar-btn", "click", toggleRightSidebar);

    bind("close-shortcut-settings-btn", "click", closeShortcutSettings);
    bind("start-shortcut-capture-btn", "click", startShortcutCapture);

    bind("menu-toggle", "click", toggleSidebar);
    bind("shuffle-btn", "click", () => {
        window.shuffleQuestions?.();
        window.shuffleOptions?.();
        clearAnswersWithUndo("Questions shuffled — answers cleared.");
    });
    bind("practice-btn", "click", () => window.practiceWrongAnswers?.());
    bind("review-wrong-btn", "click", () => window.reviewWrongAnswers?.());
    bind("clear-wrong-btn", "click", () => window.clearWrongAnswerHistory?.());
    bind("eval-btn", "click", () => window.evaluateQuiz?.());
    bind("clear-btn", "click", () => clearAnswersWithUndo());
    bind("next-mistake-btn", "click", () => window.goToNextMistake?.());

    bind("fc-close-btn", "click", () => window.closeFlashcards?.());
    bind("fc-end-btn", "click", () => window.closeFlashcards?.());
    bind("fc-next-btn", "click", () => window.fcNext?.());
    bind("fc-reset-btn", "click", () => window.resetFlashcardsProgress?.());

    const quizSetList = document.getElementById("quiz-set-list");
    if (quizSetList) {
        quizSetList.addEventListener("click", (e) => {
            const btn = e.target.closest(".quiz-set-btn");
            if (btn?.dataset.quizSetId) {
                window.selectQuizSet?.(btn.dataset.quizSetId);
            }
        });
    }

    const flashcardView = document.getElementById("flashcard-view");
    if (flashcardView) {
        flashcardView.addEventListener("click", (e) => {
            const opt = e.target.closest(".fc-option[data-fc-value]");
            if (opt) {
                if (opt.dataset.fcKind === "checkbox") {
                    window.fcToggleMultiOption?.(opt);
                } else {
                    window.fcSelectOption?.(
                        opt,
                        opt.dataset.fcValue,
                        opt.dataset.fcCorrect,
                        opt.dataset.fcQid,
                    );
                }
                return;
            }
            const submitBtn = e.target.closest("[data-fc-submit]");
            if (submitBtn) {
                window.submitCurrentFlashcardText?.();
                return;
            }
            const submitMultiBtn = e.target.closest("[data-fc-submit-multi]");
            if (submitMultiBtn) {
                const current = window.fcQueue?.[window.fcIndex];
                if (current) {
                    window.fcSubmitMulti?.(current.qId, current.correctVal);
                }
                return;
            }
            const submitInteractiveBtn = e.target.closest("[data-fc-submit-interactive]");
            if (submitInteractiveBtn) {
                const current = window.fcQueue?.[window.fcIndex];
                if (current) {
                    window.fcSubmitInteractive?.(current.qId, current.kind);
                }
                return;
            }
            const action = e.target.closest("[data-fc-action]");
            if (action?.dataset.fcAction === "restart") {
                window.resetFlashcardsProgress?.();
            } else if (action?.dataset.fcAction === "close") {
                window.closeFlashcards?.();
            }
        });
    }
}

const exportedUi = {
    clearAnswersWithUndo,
    getDefaultSidebarShortcut,
    getSidebarShortcut,
    formatShortcut,
    shortcutMatches,
    updateSidebarShortcutLabel,
    openShortcutSettings,
    closeShortcutSettings,
    startShortcutCapture,
    saveSidebarShortcut,
    updateRightSidebarAvailability,
    toggleRightSidebar,
    isCommandPaletteOpen,
    renderCommandPalette,
    openCommandPalette,
    closeCommandPalette,
    runCommand,
    runFirstVisibleCommand,
    bindUiEvents,
    toggleSidebar,
    generateTreeNav,
    toggleFilter,
    toggleQuizSetSelector,
    selectAllSections,
    syncSectionFilterSelection,
    applySectionFilter,
    handleScroll,
};

Object.assign(window, exportedUi);

export {
    clearAnswersWithUndo,
    getDefaultSidebarShortcut,
    getSidebarShortcut,
    formatShortcut,
    shortcutMatches,
    updateSidebarShortcutLabel,
    openShortcutSettings,
    closeShortcutSettings,
    startShortcutCapture,
    saveSidebarShortcut,
    updateRightSidebarAvailability,
    toggleRightSidebar,
    isCommandPaletteOpen,
    renderCommandPalette,
    openCommandPalette,
    closeCommandPalette,
    runCommand,
    runFirstVisibleCommand,
    bindUiEvents,
    toggleSidebar,
    generateTreeNav,
    toggleFilter,
    toggleQuizSetSelector,
    selectAllSections,
    syncSectionFilterSelection,
    applySectionFilter,
    handleScroll,
};
