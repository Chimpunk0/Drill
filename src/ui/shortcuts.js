import { UI_STRINGS } from "./strings.js";

const SIDEBAR_SHORTCUT_STORAGE_KEY = "quiz_sidebar_shortcut";

function getDefaultSidebarShortcut() {
    const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
    return isMac
        ? { key: "s", ctrl: true, meta: true, alt: false, shift: false }
        : { key: "s", ctrl: true, meta: false, alt: true, shift: false };
}

function getSidebarShortcut() {
    try {
        const stored = localStorage.getItem(SIDEBAR_SHORTCUT_STORAGE_KEY);
        if (stored) return JSON.parse(stored);
    } catch (e) {}
    return getDefaultSidebarShortcut();
}

function formatShortcut(shortcut) {
    const parts = [];
    if (shortcut.ctrl) parts.push("Ctrl");
    if (shortcut.meta) parts.push("Cmd");
    if (shortcut.alt) parts.push("Alt");
    if (shortcut.shift) parts.push("Shift");
    parts.push(shortcut.key.toUpperCase());
    return parts.join(" + ");
}

function shortcutMatches(e, shortcut) {
    return (
        e.key.toLowerCase() === shortcut.key &&
        e.ctrlKey === shortcut.ctrl &&
        e.metaKey === shortcut.meta &&
        e.altKey === shortcut.alt &&
        e.shiftKey === shortcut.shift
    );
}

function updateSidebarShortcutLabel() {
    const label = document.getElementById("sidebar-shortcut-label");
    if (label) label.textContent = formatShortcut(getSidebarShortcut());
}

function openShortcutSettings() {
    const overlay = document.getElementById("shortcut-settings-overlay");
    if (overlay) overlay.classList.add("visible");
    window.capturingShortcut = false;
    updateSidebarShortcutLabel();
    const hint = document.getElementById("shortcut-capture-hint");
    if (hint) hint.textContent = "";
}

function closeShortcutSettings() {
    const overlay = document.getElementById("shortcut-settings-overlay");
    if (overlay) overlay.classList.remove("visible");
    window.capturingShortcut = false;
}

function startShortcutCapture() {
    window.capturingShortcut = true;
    const hint = document.getElementById("shortcut-capture-hint");
    if (hint) hint.textContent = UI_STRINGS.shortcuts.capturePrompt;
}

function saveSidebarShortcut(e) {
    const key = e.key.toLowerCase();
    const ignored = ["control", "meta", "alt", "shift", "escape"];
    if (ignored.includes(key)) return false;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) return false;
    const shortcut = {
        key,
        ctrl: e.ctrlKey,
        meta: e.metaKey,
        alt: e.altKey,
        shift: e.shiftKey,
    };
    try {
        localStorage.setItem(
            SIDEBAR_SHORTCUT_STORAGE_KEY,
            JSON.stringify(shortcut),
        );
    } catch (err) {}
    window.capturingShortcut = false;
    updateSidebarShortcutLabel();
    const hint = document.getElementById("shortcut-capture-hint");
    if (hint) hint.textContent = UI_STRINGS.shortcuts.saved;
    return true;
}

export {
    getDefaultSidebarShortcut,
    getSidebarShortcut,
    formatShortcut,
    shortcutMatches,
    updateSidebarShortcutLabel,
    openShortcutSettings,
    closeShortcutSettings,
    startShortcutCapture,
    saveSidebarShortcut,
};
