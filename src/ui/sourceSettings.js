const ACTIVE_SOURCE_STORAGE_KEY = "drill_active_quiz_source";
const HELPER_API_URL = "http://127.0.0.1:47831";

const SOURCE_ICONS = {
    github: "src/assets/github-source.svg",
    local: "src/assets/local-source.svg",
};

function escapeSourceHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#039;",
    })[char] || char);
}

function getStoredSource() {
    try {
        return JSON.parse(localStorage.getItem(ACTIVE_SOURCE_STORAGE_KEY) || "null");
    } catch (e) {
        return null;
    }
}

function saveStoredSource(source) {
    try {
        localStorage.setItem(ACTIVE_SOURCE_STORAGE_KEY, JSON.stringify(source));
    } catch (e) {}
}

function clearStoredSource() {
    try {
        localStorage.removeItem(ACTIVE_SOURCE_STORAGE_KEY);
    } catch (e) {}
}

function setSourceStatus(message, type = "info") {
    const el = document.getElementById("source-settings-status");
    if (!el) return;
    el.textContent = message;
    el.dataset.type = type;
}

function sourceReload() {
    const url = new URL(window.location.href);
    url.searchParams.delete("set");
    url.searchParams.delete("manifest");
    window.location.replace(url.toString());
}

function hardResetToDefaultSource() {
    clearStoredSource();
    const url = new URL(window.location.href);
    url.searchParams.delete("set");
    url.searchParams.delete("manifest");
    window.location.href = url.toString();
}

async function helperFetch(path, options = {}) {
    return fetch(`${HELPER_API_URL}${path}`, {
        ...options,
        mode: "cors",
        credentials: "omit",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {}),
        },
    });
}

function githubShortcutToManifest(value) {
    const parts = String(value || "").trim().split("/").filter(Boolean);
    if (parts.length < 2) return "";
    const [owner, repo, branch = "main"] = parts;
    return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/quiz_sets/index.json`;
}

function renderHelperSources(payload) {
    const list = document.getElementById("source-helper-list");
    if (!list) return;
    const stored = getStoredSource();
    if (!payload.sources?.length) {
        list.innerHTML = `<p class="source-settings-empty">No desktop helper sources yet. Add them in the helper app.</p>`;
        return;
    }
    list.innerHTML = payload.sources.map((source) => {
        const selected = stored?.mode === "helper" && stored?.sourceId === source.id;
        const active = payload.activeId === source.id;
        const detail = source.kind === "github"
            ? `${source.owner || ""}/${source.repo || ""}@${source.branch || "main"}`
            : source.localPath || "";
        const icon = SOURCE_ICONS[source.kind] || SOURCE_ICONS.github;
        return `
            <button class="source-settings-source${selected ? " selected" : ""}" data-helper-source-id="${escapeSourceHtml(source.id)}">
                <img src="${icon}" alt="" aria-hidden="true" />
                <span>
                    <strong>${escapeSourceHtml(source.label)}</strong>
                    <small>${escapeSourceHtml(detail)}</small>
                    ${active ? "<em>helper active</em>" : ""}
                </span>
            </button>
        `;
    }).join("");
}

async function loadHelperSources() {
    const response = await helperFetch("/sources");
    if (!response.ok) throw new Error(`Desktop helper returned HTTP ${response.status}`);
    const payload = await response.json();
    renderHelperSources(payload);
    return payload;
}

async function selectHelperSource(id) {
    const response = await helperFetch("/sources/active", {
        method: "POST",
        body: JSON.stringify({ id }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Desktop helper returned HTTP ${response.status}`);
    if (!payload.source?.manifestUrl) throw new Error("Helper source did not return a manifest URL.");
    saveStoredSource({
        mode: "helper",
        sourceId: payload.source.id,
        label: payload.source.label,
        manifestUrl: payload.source.manifestUrl,
    });
    sourceReload();
}

function saveBrowserSource() {
    const manifestInput = document.getElementById("source-manifest-url");
    const shortcutInput = document.getElementById("source-github-shortcut");
    const manifestUrl = manifestInput?.value.trim() || githubShortcutToManifest(shortcutInput?.value);
    if (!manifestUrl) {
        setSourceStatus("Add a manifest URL or GitHub shortcut first.", "error");
        return;
    }
    saveStoredSource({
        mode: "single",
        label: "Browser source",
        manifestUrl,
    });
    sourceReload();
}

function resetDefaultSource() {
    hardResetToDefaultSource();
}

async function openSourceSettings() {
    const overlay = document.getElementById("source-settings-overlay");
    if (!overlay) return;
    overlay.classList.add("visible");
    overlay.setAttribute("aria-hidden", "false");
    const stored = getStoredSource();
    const manifestInput = document.getElementById("source-manifest-url");
    if (manifestInput) manifestInput.value = stored?.mode === "single" ? stored.manifestUrl || "" : "";
    setSourceStatus(`Current manifest: ${window.QUIZ_MANIFEST_URL || "quiz_sets/index.json"}`);
    try {
        await loadHelperSources();
        setSourceStatus("Desktop helper sources are available.", "success");
    } catch (error) {
        const list = document.getElementById("source-helper-list");
        if (list) {
            list.innerHTML = `<p class="source-settings-empty">Desktop helper not available. Browser source mode supports one active source.</p>`;
        }
        setSourceStatus(error.message || "Desktop helper not available.", "info");
    }
}

function closeSourceSettings() {
    const overlay = document.getElementById("source-settings-overlay");
    if (!overlay) return;
    overlay.classList.remove("visible");
    overlay.setAttribute("aria-hidden", "true");
}

function bindSourceSettingsEvents() {
    document.getElementById("open-source-settings-btn")?.addEventListener("click", openSourceSettings);
    document.getElementById("source-settings-close-btn")?.addEventListener("click", closeSourceSettings);
    document.getElementById("source-save-browser-btn")?.addEventListener("click", saveBrowserSource);
    document.getElementById("source-reset-default-btn")?.addEventListener("click", resetDefaultSource);
    document.getElementById("source-settings-overlay")?.addEventListener("click", (event) => {
        if (event.target?.id === "source-settings-overlay") closeSourceSettings();
    });
    document.getElementById("source-helper-list")?.addEventListener("click", (event) => {
        const item = event.target.closest("[data-helper-source-id]");
        if (!item) return;
        selectHelperSource(item.dataset.helperSourceId).catch((error) => {
            setSourceStatus(error.message || String(error), "error");
        });
    });
}

Object.assign(window, {
    openSourceSettings,
    closeSourceSettings,
    bindSourceSettingsEvents,
    resetQuizSourceToDefault: hardResetToDefaultSource,
});

export {
    openSourceSettings,
    closeSourceSettings,
    bindSourceSettingsEvents,
};
