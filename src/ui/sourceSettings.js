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

function activeSourceLabel() {
    const stored = getStoredSource();
    if (stored?.mode === "helper") return stored.label || "helper source";
    if (stored?.mode === "single") return stored.label || "browser source";
    return "bundled";
}

function updateActiveSourceIndicator() {
    const indicator = document.getElementById("active-source-indicator");
    if (!indicator) return;
    indicator.textContent = activeSourceLabel();
}

function sourceReload() {
    const url = new URL(window.location.href);
    url.searchParams.delete("set");
    url.searchParams.delete("manifest");
    window.location.replace(url.toString());
}

function hardResetToDefaultSource() {
    clearStoredSource();
    updateActiveSourceIndicator();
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
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) {
        throw new Error("Paste direct manifest URLs into Manifest URL. The GitHub shortcut expects owner/repo/branch.");
    }
    const parts = raw.split("/").filter(Boolean);
    if (parts.length < 2) {
        throw new Error("GitHub shortcut must look like owner/repo or owner/repo/branch.");
    }
    const [owner, repo, branch = "main", ...manifestParts] = parts;
    const safePart = /^[A-Za-z0-9_.-]+$/;
    if (!safePart.test(owner) || !safePart.test(repo) || !safePart.test(branch)) {
        throw new Error("GitHub shortcut has invalid owner, repo, or branch characters.");
    }
    const manifestPath = manifestParts.length ? manifestParts.join("/") : "quiz_sets/index.json";
    if (
        manifestPath.startsWith("/") ||
        manifestPath.includes("\\") ||
        manifestPath.split("/").some((part) => !part || part === "." || part === "..")
    ) {
        throw new Error("GitHub shortcut manifest path must stay inside the repository.");
    }
    return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${manifestPath.split("/").map(encodeURIComponent).join("/")}`;
}

function getBrowserManifestCandidate() {
    const manifestInput = document.getElementById("source-manifest-url");
    const shortcutInput = document.getElementById("source-github-shortcut");
    const direct = manifestInput?.value.trim();
    const shortcut = shortcutInput?.value.trim();
    if (direct && shortcut) {
        throw new Error("Use either Manifest URL or GitHub shortcut, not both.");
    }
    const manifestUrl = direct || githubShortcutToManifest(shortcut);
    if (!manifestUrl) {
        throw new Error("Add a manifest URL or GitHub shortcut first.");
    }
    let parsed;
    try {
        parsed = new URL(manifestUrl);
    } catch (error) {
        throw new Error("Manifest URL is not a valid URL.");
    }
    if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
        throw new Error("Manifest URL must use HTTPS, localhost, or the desktop helper.");
    }
    return parsed.toString();
}

async function validateManifestUrl(manifestUrl) {
    let response;
    try {
        response = await fetch(manifestUrl, { cache: "no-cache" });
    } catch (error) {
        throw new Error(`Could not reach manifest URL. ${error.message || error}`);
    }
    if (!response.ok) {
        throw new Error(`Could not load source manifest. HTTP ${response.status}.`);
    }
    let manifest;
    try {
        manifest = await response.json();
    } catch (error) {
        throw new Error(`Manifest did not contain valid JSON. ${error.message || error}`);
    }
    if (!manifest || !Array.isArray(manifest.sets)) {
        throw new Error("Manifest must contain a sets array.");
    }
    const validCount = manifest.sets.filter((set) => set?.id && set?.label && set?.dataUrl).length;
    if (!validCount) {
        throw new Error("Manifest does not contain any usable quiz sets with id, label, and dataUrl.");
    }
    return validCount;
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
            ? `${source.owner || ""}/${source.repo || ""}@${source.branch || "main"} · ${source.manifestPath || "quiz_sets/index.json"}`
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

function helperStatusMessage(error) {
    return error instanceof TypeError
        ? "Desktop helper is not running — you can still use a browser source below."
        : error.message || "Desktop helper not available.";
}

async function loadHelperSources() {
    const response = await helperFetch("/sources");
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Desktop helper returned HTTP ${response.status}`);
    renderHelperSources(payload);
    return payload;
}

async function selectHelperSource(id) {
    setSourceStatus("Testing helper source before switching...");
    const testResponse = await helperFetch("/sources/test", {
        method: "POST",
        body: JSON.stringify({ id }),
    });
    const testPayload = await testResponse.json();
    if (!testResponse.ok) throw new Error(testPayload.error || `Source test failed with HTTP ${testResponse.status}`);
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
    updateActiveSourceIndicator();
    sourceReload();
}

async function testBrowserSource() {
    try {
        const manifestUrl = getBrowserManifestCandidate();
        setSourceStatus("Testing browser source...");
        const count = await validateManifestUrl(manifestUrl);
        setSourceStatus(`Browser source is valid and contains ${count} quiz set(s).`, "success");
        return manifestUrl;
    } catch (error) {
        setSourceStatus(error.message || String(error), "error");
        throw error;
    }
}

async function saveBrowserSource() {
    try {
        const manifestUrl = await testBrowserSource();
        saveStoredSource({
            mode: "single",
            label: "Browser source",
            manifestUrl,
        });
        updateActiveSourceIndicator();
        sourceReload();
    } catch (error) {}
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
    updateActiveSourceIndicator();
    setSourceStatus(`Current manifest: ${window.QUIZ_MANIFEST_URL || "quiz_sets/index.json"}`);
    try {
        await loadHelperSources();
        setSourceStatus("Desktop helper sources are available.", "success");
    } catch (error) {
        const list = document.getElementById("source-helper-list");
        if (list) {
            list.innerHTML = `<p class="source-settings-empty">Desktop helper not available. Browser source mode supports one active source.</p>`;
        }
        setSourceStatus(helperStatusMessage(error), "info");
    }
}

function closeSourceSettings() {
    const overlay = document.getElementById("source-settings-overlay");
    if (!overlay) return;
    overlay.classList.remove("visible");
    overlay.setAttribute("aria-hidden", "true");
}

function bindSourceSettingsEvents() {
    updateActiveSourceIndicator();
    document.getElementById("open-source-settings-btn")?.addEventListener("click", openSourceSettings);
    document.getElementById("source-settings-close-btn")?.addEventListener("click", closeSourceSettings);
    document.getElementById("source-save-browser-btn")?.addEventListener("click", saveBrowserSource);
    document.getElementById("source-test-browser-btn")?.addEventListener("click", () => {
        testBrowserSource().catch(() => {});
    });
    document.getElementById("source-reset-default-btn")?.addEventListener("click", resetDefaultSource);
    document.getElementById("source-settings-overlay")?.addEventListener("click", (event) => {
        if (event.target?.id === "source-settings-overlay") closeSourceSettings();
    });
    document.getElementById("source-helper-list")?.addEventListener("click", (event) => {
        const item = event.target.closest("[data-helper-source-id]");
        if (!item) return;
        selectHelperSource(item.dataset.helperSourceId).catch((error) => {
            setSourceStatus(helperStatusMessage(error), "error");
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
