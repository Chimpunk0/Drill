// Centralized keyboard dispatcher.
// Handles global shortcuts and delegates mode-specific keys to the active mode.

function bindGlobalKeyboard() {
    document.addEventListener("keydown", (e) => {
        const target = e.target;
        const isTyping =
            target &&
            (target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.tagName === "SELECT" ||
                target.isContentEditable);

        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            if (window.isCommandPaletteOpen?.()) window.closeCommandPalette?.();
            else window.openCommandPalette?.();
            return;
        }

        if (window.isCommandPaletteOpen?.()) {
            if (e.key === "Escape") {
                window.closeCommandPalette?.();
                return;
            }
            if (e.key === "Enter") {
                e.preventDefault();
                window.runFirstVisibleCommand?.();
                return;
            }
            return;
        }

        if (window.capturingShortcut) {
            if (e.key === "Escape") {
                window.capturingShortcut = false;
                const hint = document.getElementById("shortcut-capture-hint");
                if (hint) hint.textContent = "";
                return;
            }
            if (window.saveSidebarShortcut?.(e)) e.preventDefault();
            return;
        }

        const shortcutOverlay = document.getElementById("shortcut-settings-overlay");
        if (
            e.key === "Escape" &&
            shortcutOverlay &&
            shortcutOverlay.classList.contains("visible")
        ) {
            window.closeShortcutSettings?.();
            return;
        }

        // Let editor or source modals handle their own keys without triggering mode shortcuts.
        if (
            document.getElementById("quiz-editor-overlay")?.classList.contains("visible") ||
            document.getElementById("source-settings-overlay")?.classList.contains("visible")
        ) {
            return;
        }

        const mode = window.getCurrentMode?.() || document.body.dataset.mode || "quiz";

        if (mode === "focus") {
            if (target?.closest?.("#sidebar")) return;
            if (window.handleFocusKey?.(e, { isTyping, target })) {
                return;
            }
        } else if (mode === "flashcards") {
            if (target?.closest?.("#sidebar")) return;
            if (window.handleSrsKey?.(e, { isTyping, target })) {
                return;
            }
        }

        if (!isTyping && window.shortcutMatches?.(e, window.getSidebarShortcut?.())) {
            e.preventDefault();
            window.toggleSidebar?.();
        }
    });
}

Object.assign(window, { bindGlobalKeyboard });

export { bindGlobalKeyboard };
