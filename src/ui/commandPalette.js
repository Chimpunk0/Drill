import { UI_STRINGS } from "./strings.js";
import { openShortcutSettings } from "./shortcuts.js";
import { toggleRightSidebar, toggleSidebar } from "./sidebars.js";

const COMMANDS = [
    { id: "toggle-sidebar", label: UI_STRINGS.commands.toggleSidebar, action: () => toggleSidebar() },
    { id: "toggle-structure", label: UI_STRINGS.commands.toggleStructure, action: () => toggleRightSidebar() },
    { id: "toggle-theme", label: UI_STRINGS.commands.toggleTheme, action: () => window.toggleTheme?.() },
    { id: "editor", label: UI_STRINGS.commands.editor, action: () => window.openQuizEditor?.() },
    { id: "evaluate", label: UI_STRINGS.commands.evaluate, action: () => window.evaluateQuiz?.() },
    { id: "clear", label: UI_STRINGS.commands.clear, action: () => window.clearAnswersWithUndo?.() },
    { id: "quiz", label: UI_STRINGS.commands.quiz, action: () => window.setMode?.("quiz") },
    { id: "focus", label: UI_STRINGS.commands.focus, action: () => window.setMode?.("focus") },
    { id: "flashcards", label: UI_STRINGS.commands.flashcards, action: () => window.setMode?.("flashcards") },
    { id: "practice-wrong", label: UI_STRINGS.commands.practiceWrong, action: () => window.practiceWrongAnswers?.() },
    { id: "review-wrong", label: UI_STRINGS.commands.reviewWrong, action: () => window.reviewWrongAnswers?.() },
    { id: "shortcuts", label: UI_STRINGS.commands.shortcuts, action: () => openShortcutSettings() },
];

function isCommandPaletteOpen() {
    const overlay = document.getElementById("command-palette-overlay");
    return !!overlay && overlay.classList.contains("visible");
}

function renderCommandPalette(query = "") {
    const list = document.getElementById("command-palette-list");
    if (!list) return;
    const normalized = query.trim().toLowerCase();
    const matches = COMMANDS.filter((command) =>
        command.label.toLowerCase().includes(normalized),
    );
    list.innerHTML = matches
        .map(
            (command, index) =>
                `<button class="command-palette-item${index === 0 ? " active" : ""}" data-command-id="${command.id}">${command.label}</button>`,
        )
        .join("");
}

function openCommandPalette() {
    const overlay = document.getElementById("command-palette-overlay");
    const input = document.getElementById("command-palette-input");
    if (!overlay || !input) return;
    overlay.classList.add("visible");
    input.value = "";
    renderCommandPalette();
    setTimeout(() => input.focus(), 0);
}

function closeCommandPalette() {
    const overlay = document.getElementById("command-palette-overlay");
    if (overlay) overlay.classList.remove("visible");
}

function runCommand(commandId) {
    const command = COMMANDS.find((item) => item.id === commandId);
    if (!command) return;
    closeCommandPalette();
    command.action();
}

function runFirstVisibleCommand() {
    const first = document.querySelector(".command-palette-item");
    if (first) runCommand(first.dataset.commandId);
}

export {
    COMMANDS,
    isCommandPaletteOpen,
    renderCommandPalette,
    openCommandPalette,
    closeCommandPalette,
    runCommand,
    runFirstVisibleCommand,
};
