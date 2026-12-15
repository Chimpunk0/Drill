// Initialize
document.addEventListener("DOMContentLoaded", async () => {
    loadTheme();
    await loadQuizManifest();
    renderQuizSetSelector();
    updateSidebarShortcutLabel();
    updateRightSidebarAvailability();
    bindUiEvents();
    window.bindGlobalKeyboard?.();
    bindSourceSettingsEvents();
    bindQuizEditorEvents();
    window.bindInteractiveQuestionEvents?.();

    // Command palette input
    const commandInput = document.getElementById("command-palette-input");
    const commandList = document.getElementById("command-palette-list");
    if (commandInput) {
        commandInput.addEventListener("input", (e) =>
            renderCommandPalette(e.target.value),
        );
    }
    if (commandList) {
        commandList.addEventListener("click", (e) => {
            const item = e.target.closest(".command-palette-item");
            if (item) runCommand(item.dataset.commandId);
        });
    }

    const ok = await loadQuizContent();
    if (!ok) return;

    generateTreeNav();
    loadAnswers();
    updateQuizProgress();
    updateWrongAnswerControls();

    // Auto-save on any input change
    document.addEventListener("change", (e) => {
        if (e.target.closest(".quiz-editor-overlay")) return;
        if (e.target.matches('input[type="radio"], input[type="checkbox"], input[type="text"], select.cloze-select')) {
            if (e.target.closest("#focus-view") || e.target.closest("#srs-view")) return;
            saveAnswers();
            updateQuizProgress();
        }
    });
    document.addEventListener("input", (e) => {
        if (e.target.closest(".quiz-editor-overlay")) return;
        if (e.target.matches('input[type="text"]')) {
            if (e.target.closest("#focus-view")) {
                if (e.target.id === "fo-text-input") saveFocusProgress();
                return;
            }
            if (e.target.closest("#srs-view")) return;
            saveAnswers();
            updateQuizProgress();
        }
    });
    window.addEventListener("beforeunload", () => {
        if (window.getCurrentMode?.() === "focus") {
            saveFocusProgress();
        }
    });

    window.addEventListener("scroll", handleScroll);

    // Handle window resize
    window.addEventListener("resize", () => {
        const sidebar = document.getElementById("sidebar");
        const overlay = document.getElementById("sidebar-overlay");
        const mainContent = document.getElementById("main-content");

        if (window.innerWidth > 768) {
            overlay.classList.remove("visible");
            if (sidebarVisible) {
                mainContent.classList.remove("full-width");
            } else {
                mainContent.classList.add("full-width");
            }
            mainContent.classList.toggle(
                "with-right-sidebar",
                rightSidebarVisible && window.innerWidth > 1100,
            );
        } else {
            if (sidebarVisible) {
                overlay.classList.add("visible");
            }
            mainContent.classList.remove("with-right-sidebar");
        }
        updateRightSidebarAvailability();
    });

    window.resumeLastMode?.();
});
