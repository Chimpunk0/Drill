function showAppError(title, detail) {
    const mount = document.getElementById("quiz-sections-mount");
    if (!mount) return;
    mount.innerHTML = `
        <div class="app-error">
            <strong>${escapeHtml(title)}</strong>
            <p>${escapeHtml(detail)}</p>
            ${window.resetQuizSourceToDefault ? `<button class="btn btn-secondary" type="button" onclick="window.resetQuizSourceToDefault()">Použiť zabudovaný zdroj</button>` : ""}
        </div>
    `;
}

function getCurrentQuizSet() {
    const id = window.QUIZ_SET_ID;
    const sets = window.QUIZ_SETS || [];
    return sets.find((set) => set.id === id) || null;
}

function normalizeDataUrl(dataUrl, manifestUrl) {
    if (!dataUrl || /^(?:[a-z]+:|\/|#)/i.test(dataUrl)) return dataUrl;
    const manifestBase = manifestUrl.slice(0, manifestUrl.lastIndexOf("/") + 1);
    return manifestBase + dataUrl;
}

function normalizeManifestSets(manifest, manifestUrl) {
    if (!manifest || !Array.isArray(manifest.sets)) {
        throw new Error("Manifest must contain a sets array.");
    }
    const sets = manifest.sets
        .filter((set) => set && set.id && set.label && set.dataUrl)
        .map((set) => ({
            id: String(set.id),
            label: String(set.label),
            dataUrl: normalizeDataUrl(String(set.dataUrl), manifestUrl),
            source: normalizeQuizSetSource(set.source),
        }));
    if (!sets.length) {
        throw new Error("Manifest does not contain any valid quiz sets.");
    }
    return sets;
}

function normalizeQuizSetSource(source) {
    if (!source || typeof source !== "object") return null;
    if (source.type !== "github") return null;
    const owner = String(source.owner || "").trim();
    const repo = String(source.repo || "").trim();
    const branch = String(source.branch || "").trim();
    const path = String(source.path || "").trim();
    if (!owner || !repo || !branch || !path) return null;
    return { type: "github", owner, repo, branch, path };
}

function chooseActiveQuizSet() {
    const sets = window.QUIZ_SETS || [];
    if (!sets.length) {
        window.QUIZ_SET_ID = null;
        return;
    }
    const requested = window.QUIZ_SET_ID;
    if (requested && sets.some((set) => set.id === requested)) return;
    window.QUIZ_SET_ID =
        (sets[0] && sets[0].id) ||
        "bpc-vba-2026/default";
}

async function loadQuizManifest() {
    const manifestUrl = window.QUIZ_MANIFEST_URL || "quiz_sets/index.json";
    const isDefaultManifest = manifestUrl === "quiz_sets/index.json";
    window.QUIZ_MANIFEST_ERROR = null;
    try {
        const res = await fetch(manifestUrl, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const manifest = await res.json();
        window.QUIZ_SETS = normalizeManifestSets(manifest, manifestUrl);
        window.QUIZ_MANIFEST = manifest;
    } catch (err) {
        console.warn("loadQuizManifest; using fallback quiz sets", err);
        window.QUIZ_MANIFEST_ERROR = `Could not load quiz source manifest from ${manifestUrl}: ${err.message || err}`;
        window.QUIZ_SETS = isDefaultManifest ? (window.QUIZ_FALLBACK_SETS || window.QUIZ_SETS || []) : [];
        window.QUIZ_MANIFEST = null;
    }
    chooseActiveQuizSet();
    return window.QUIZ_SETS;
}

function getCurrentQuizSetAssetBase() {
    const set = getCurrentQuizSet();
    const dataUrl = set?.dataUrl || `quiz_sets/${window.QUIZ_SET_ID}.json`;
    const slashIndex = dataUrl.lastIndexOf("/");
    return slashIndex === -1 ? "" : dataUrl.slice(0, slashIndex + 1);
}

function getQuizDataUrl() {
    const set = getCurrentQuizSet();
    return set?.dataUrl || `quiz_sets/${window.QUIZ_SET_ID}.json`;
}

async function loadQuizSetData() {
    const set = getCurrentQuizSet();
    if (window.QUIZ_MANIFEST_ERROR && !(window.QUIZ_SETS || []).length) {
        showAppError(
            "Nepodarilo sa načítať zdroj kvízov.",
            window.QUIZ_MANIFEST_ERROR,
        );
        return null;
    }
    if (!set) {
        showAppError(
            "Unknown quiz set.",
            `Set "${window.QUIZ_SET_ID}" is not registered in quiz_sets/index.json.`,
        );
        return null;
    }

    try {
        const res = await fetch(getQuizDataUrl(), { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        window.QUIZ_ORIGINAL_DATA = JSON.parse(JSON.stringify(data));
        const draft = window.getQuizEditorDraftForCurrentSet?.();
        return draft || data;
    } catch (err) {
        console.error("loadQuizSetData", err);
        showAppError(
            "Could not load quiz set.",
            err.message || "Check the path to the quiz set JSON file.",
        );
        return null;
    }
}

function renderQuizSetSelector() {
    const sets = window.QUIZ_SETS || [];
    const current = window.QUIZ_SET_ID;
    const container = document.getElementById("quiz-set-list");
    if (!container) return;
    container.innerHTML = sets
        .map(
            (s) =>
                `<button class="quiz-set-btn${s.id === current ? " active" : ""}" data-quiz-set-id="${escapeHtml(s.id)}">${escapeHtml(s.label)}</button>`,
        )
        .join("");
}

function selectQuizSet(id) {
    const url = new URL(window.location.href);
    url.searchParams.set("set", id);
    window.location.href = url.toString();
}

/* ─── Theme Toggle ─────────────────────────────────────────────────── */
const THEME_STORAGE_KEY = "quiz_theme_preference";

function applyTheme(theme) {
    const html = document.documentElement;
    const icon = document.getElementById("theme-toggle-icon");
    if (theme === "dark") {
        html.setAttribute("data-theme", "dark");
        if (icon) {
            icon.src = "src/assets/sun-svgrepo-com.svg";
            icon.alt = "Light mode";
            icon.dataset.themeIcon = "sun";
        }
    } else {
        html.removeAttribute("data-theme");
        if (icon) {
            icon.src = "src/assets/moon-stars-svgrepo-com.svg";
            icon.alt = "Dark mode";
            icon.dataset.themeIcon = "moon";
        }
    }
}

function toggleTheme() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const next = isDark ? "light" : "dark";
    applyTheme(next);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (e) {}
}

function loadTheme() {
    let theme = "light";
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (stored) theme = stored;
    } catch (e) {}
    applyTheme(theme);
}

function normalizeQuizMediaUrls(root) {
    if (!root) return;
    const base = getCurrentQuizSetAssetBase();
    root.querySelectorAll("img[src]").forEach((img) => {
        const src = img.getAttribute("src");
        if (
            !src ||
            /^(?:[a-z]+:|\/|#)/i.test(src) ||
            src.startsWith(base)
        ) {
            return;
        }
        img.setAttribute("src", base + src);
    });
}

function htmlText(item, plainKey, htmlKey) {
    const snakeKey = htmlKey.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
    if (typeof item?.[htmlKey] === "string") return item[htmlKey];
    if (typeof item?.[snakeKey] === "string") return item[snakeKey];
    const parts = richTextParts(item, plainKey);
    if (parts) return renderRichTextParts(parts);
    return escapeHtml(item?.[plainKey] || "");
}

function richText(item, plainKey, htmlKey) {
    const snakeKey = htmlKey.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
    if (typeof item?.[htmlKey] === "string") return item[htmlKey];
    if (typeof item?.[snakeKey] === "string") return item[snakeKey];
    const parts = richTextParts(item, plainKey);
    if (parts) return renderRichTextParts(parts);
    return renderFormattedText(item?.[plainKey] || "");
}

function richTextParts(item, plainKey) {
    const camelKey = `${plainKey}Parts`;
    const snakeKey = `${plainKey}_parts`;
    if (Array.isArray(item?.[camelKey])) return item[camelKey];
    if (Array.isArray(item?.[snakeKey])) return item[snakeKey];
    return null;
}

function renderRichTextParts(parts) {
    return parts
        .map((part) => {
            if (!part || typeof part !== "object") return "";
            if (part.type === "text") {
                return renderTextSegment(part.text || "");
            }
            if (part.type === "inlineCode") {
                return `<code>${escapeHtml(part.code || "")}</code>`;
            }
            if (part.type === "codeBlock") {
                const language = typeof part.language === "string" && part.language.trim()
                    ? `${part.language.trim()}\n`
                    : "";
                return renderCodeBlock(`${language}${part.code || ""}`);
            }
            return "";
        })
        .join("");
}

function renderFormattedText(value) {
    const text = String(value || "");
    const inlineCode = extractInlineCodeBlock(text);
    if (inlineCode) {
        return `${renderTextSegment(inlineCode.before)}${renderCodeBlock(`c\n${inlineCode.code}`)}`;
    }

    const parts = [];
    let lastIndex = 0;
    const fenceRe = /```([\s\S]*?)```/g;
    let match;

    while ((match = fenceRe.exec(text))) {
        if (match.index > lastIndex) {
            parts.push(renderTextSegment(text.slice(lastIndex, match.index)));
        }
        parts.push(renderCodeBlock(match[1]));
        lastIndex = fenceRe.lastIndex;
    }

    if (lastIndex < text.length) {
        parts.push(renderTextSegment(text.slice(lastIndex)));
    }

    return parts.join("");
}

function extractInlineCodeBlock(text) {
    if (text.includes("```")) return null;
    const codeStart = findInlineCodeStart(text);
    if (codeStart === -1) return null;
    const before = text.slice(0, codeStart).trimEnd();
    const code = text.slice(codeStart).trim();
    if (!before || !/[;{}]/.test(code)) return null;
    return { before, code };
}

function findInlineCodeStart(text) {
    const patterns = [
        /\b(?:int|void|char|unsigned|static|const)\s+\**[A-Za-z_][A-Za-z0-9_]*\s*\(/,
        /\bEVP_[A-Za-z0-9_]*\s*\*+\s*[A-Za-z_][A-Za-z0-9_]*\s*\(/,
        /\bFILE\s*\*\s*[A-Za-z_][A-Za-z0-9_]*\s*;/,
        /\bfor\s*\(/,
    ];

    return patterns.reduce((best, pattern) => {
        const match = pattern.exec(text);
        if (!match) return best;
        return best === -1 ? match.index : Math.min(best, match.index);
    }, -1);
}

function renderTextSegment(text) {
    return escapeHtml(text)
        .replace(/\n{2,}/g, "<br><br>")
        .replace(/\n/g, "<br>");
}

function renderCodeBlock(rawContent) {
    const { language, code } = parseCodeFence(rawContent);
    const langClass = language ? ` language-${escapeHtml(language)}` : "";
    const languageLabel = language ? `<span class="codeblock-language">${escapeHtml(language)}</span>` : "";
    return `
        <figure class="codeblock${langClass}">
            ${languageLabel}
            <pre><code>${highlightCode(code, language)}</code></pre>
        </figure>
    `;
}

function parseCodeFence(rawContent) {
    let code = String(rawContent || "").replace(/^\r?\n/, "").replace(/\s+$/, "");
    let language = "";
    const knownLanguages = [
        "javascript",
        "typescript",
        "python",
        "bash",
        "shell",
        "json",
        "html",
        "css",
        "sql",
        "cpp",
        "c++",
        "c",
    ];
    const firstLine = code.match(/^([a-zA-Z0-9_+#.-]+)[ \t]*(?:\r?\n|$)/);

    if (firstLine && knownLanguages.includes(firstLine[1].toLowerCase())) {
        language = normalizeCodeLanguage(firstLine[1]);
        code = code.slice(firstLine[0].length);
    } else if (/^c(?=char|int|unsigned|void|EVP_|FILE|if|for|while|return|\{|\/\*)/.test(code)) {
        language = "c";
        code = code.slice(1);
    }

    code = formatCodeForDisplay(code.trim(), language);
    return { language, code: code.trim() };
}

function normalizeCodeLanguage(language) {
    const lang = language.toLowerCase();
    if (lang === "c++") return "cpp";
    if (lang === "shell") return "bash";
    return lang;
}

function formatCodeForDisplay(code, language) {
    if (!["c", "cpp", "javascript", "typescript"].includes(language)) return code;
    const lines = code.split(/\r?\n/);
    const looksCollapsed =
        lines.length <= 2 ||
        lines.some((line) => line.length > 120 && /[;{}]/.test(line));
    if (!looksCollapsed) return code;
    return formatBraceCode(code);
}

function formatBraceCode(code) {
    const roughLines = splitCodeStatements(code);
    const formatted = [];
    let indent = 0;

    roughLines.forEach((rawLine) => {
        const line = rawLine.trim();
        if (!line) return;
        if (line.startsWith("}")) {
            indent = Math.max(0, indent - 1);
        }
        formatted.push(`${"    ".repeat(indent)}${line}`);
        if (line.endsWith("{")) {
            indent += 1;
        }
    });

    return formatted.join("\n");
}

function splitCodeStatements(code) {
    const lines = [];
    let current = "";
    let quote = "";
    let escaped = false;
    let lineComment = false;
    let blockComment = false;

    for (let i = 0; i < code.length; i += 1) {
        const char = code[i];
        const next = code[i + 1] || "";

        current += char;

        if (lineComment) {
            if (char === "\n") {
                pushCodeLine(lines, current);
                current = "";
                lineComment = false;
            }
            continue;
        }

        if (blockComment) {
            if (char === "*" && next === "/") {
                current += next;
                i += 1;
                blockComment = false;
            }
            continue;
        }

        if (quote) {
            if (escaped) {
                escaped = false;
            } else if (char === "\\") {
                escaped = true;
            } else if (char === quote) {
                quote = "";
            }
            continue;
        }

        if (char === "/" && next === "/") {
            current += next;
            i += 1;
            lineComment = true;
            continue;
        }

        if (char === "/" && next === "*") {
            current += next;
            i += 1;
            blockComment = true;
            continue;
        }

        if (char === '"' || char === "'") {
            quote = char;
            continue;
        }

        if (char === "\n" || char === ";" || char === "{" || char === "}") {
            pushCodeLine(lines, current);
            current = "";
        }
    }

    pushCodeLine(lines, current);
    return lines;
}

function pushCodeLine(lines, line) {
    const normalized = line.replace(/\s+/g, " ").trim();
    if (normalized) lines.push(normalized);
}

function highlightCode(code, language) {
    const escaped = escapeHtml(code);
    if (!language) return escaped;
    if (["c", "cpp", "javascript", "typescript"].includes(language)) {
        return escaped
            .replace(/(&quot;.*?&quot;|'.*?')/g, '<span class="tok-string">$1</span>')
            .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-number">$1</span>')
            .replace(/\b(char|const|double|else|for|if|int|long|nullptr|return|short|sizeof|static|struct|unsigned|void|while|NULL)\b/g, '<span class="tok-keyword">$1</span>')
            .replace(/\b(EVP_[A-Za-z0-9_]+|ERR_[A-Za-z0-9_]+|strlen|malloc|free|strcpy|printf|fprintf)\b/g, '<span class="tok-function">$1</span>')
            .replace(/(\/\/.*?$|\/\*[\s\S]*?\*\/)/gm, '<span class="tok-comment">$1</span>');
    }
    if (language === "json") {
        return escaped
            .replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="tok-keyword">$1</span>$2')
            .replace(/(:\s*)(&quot;.*?&quot;)/g, '$1<span class="tok-string">$2</span>')
            .replace(/\b(true|false|null|\d+(?:\.\d+)?)\b/g, '<span class="tok-number">$1</span>');
    }
    return escaped;
}

function renderQuestionImage(question) {
    const imageHtml = question.imageHtml || question.image_html;
    if (typeof imageHtml === "string") {
        return `<div class="question-image">${imageHtml}</div>`;
    }
    if (typeof question.image === "string" && question.image.trim()) {
        return `
            <div class="question-image">
                <img class="question-image" src="${escapeHtml(question.image)}" alt="${escapeHtml(question.imageAlt || question.image_alt || "")}" loading="lazy" />
            </div>
        `;
    }
    return "";
}

function renderOptions(question, inputType) {
    return (question.options || [])
        .map((option) => {
            const value = escapeHtml(option.value);
            const textParts = richTextParts(option, "text");
            const label = typeof option.html === "string"
                ? option.html
                : textParts
                  ? renderRichTextParts(textParts)
                : escapeHtml(option.text || "");
            return `
                <label class="option">
                    <input type="${inputType}" name="${escapeHtml(question.id)}" value="${value}" /><span class="option-answer">${label}</span>
                </label>
            `;
        })
        .join("");
}

function renderQuestion(question) {
    const labelHtml = richText(question, "label", "labelHtml");
    const imageHtml = renderQuestionImage(question);
    const feedback = `<div class="feedback" id="${escapeHtml(question.id)}-fb"></div>`;

    if (question.type === "mcq" || question.type === "mcq_multi") {
        const answer = Array.isArray(question.answer)
            ? question.answer.join(",")
            : question.answer || "";
        const inputType = question.type === "mcq_multi" ? "checkbox" : "radio";
        return `
            <div class="question" id="${escapeHtml(question.id)}" data-answer="${escapeHtml(answer)}">
                <div class="question-label">${labelHtml}</div>
                ${imageHtml}
                <div class="options">${renderOptions(question, inputType)}</div>
                ${feedback}
            </div>
        `;
    }

    const keywordValues = Array.isArray(question.keywords)
        ? question.keywords
        : [];
    const keywords = JSON.stringify(keywordValues);
    const answerMode = question.answerMode
        ? ` data-answer-mode="${escapeHtml(question.answerMode)}"`
        : "";
    const hintHtmlValue = question.hintHtml || question.hint_html;
    const hintParts = richTextParts(question, "hint");
    const hintHtml = typeof hintHtmlValue === "string"
        ? hintHtmlValue
        : hintParts
          ? renderRichTextParts(hintParts)
        : question.hint
          ? escapeHtml(question.hint)
          : "";

    return `
        <div class="question" id="${escapeHtml(question.id)}" data-answer="text" data-keywords="${escapeHtml(keywords)}"${answerMode}>
            <div class="question-label">${labelHtml}</div>
            ${imageHtml}
            <div class="text-input-wrap">
                <input type="text" id="${escapeHtml(question.id)}-input" placeholder="${escapeHtml(question.placeholder || "Type your answer...")}" autocomplete="off" spellcheck="false" />
            </div>
            ${hintHtml ? `<div class="text-answer-hint">${hintHtml}</div>` : ""}
            ${feedback}
        </div>
    `;
}

function renderQuizData(data) {
    const mount = document.getElementById("quiz-sections-mount");
    if (!mount) return false;
    if (!data || !Array.isArray(data.sections)) {
        showAppError(
            "Invalid quiz set.",
            "The JSON file must contain a sections array.",
        );
        return false;
    }

    const explanations = {};
    const sections = data.sections
        .map((section, index) => {
            const sectionId = section.id || `sec_${index + 1}`;
            const questions = Array.isArray(section.questions)
                ? section.questions
                : [];
            questions.forEach((question) => {
                const explanationHtml = richText(question, "explanation", "explanationHtml");
                if (question.id && explanationHtml) {
                    explanations[question.id] = { html: explanationHtml };
                }
            });
            return `
                <div class="section" id="${escapeHtml(sectionId)}" data-section="${index + 1}">
                    <div class="section-title">${htmlText(section, "title", "titleHtml")}</div>
                    ${questions.map(renderQuestion).join("")}
                </div>
            `;
        })
        .join("");

    mount.innerHTML = `
        <h1>${escapeHtml(data.title || getCurrentQuizSet()?.label || "Quiz")}</h1>
        ${sections}
    `;
    normalizeQuizMediaUrls(mount);
    document.title = `${data.title || getCurrentQuizSet()?.label || "Quiz"} – Drill`;
    EXPLANATIONS = explanations;
    window.QUIZ_DATA = data;
    return true;
}

async function loadQuizContent() {
    const data = await loadQuizSetData();
    if (!data) return false;
    return renderQuizData(data);
}

Object.assign(window, {
    showAppError,
    getCurrentQuizSet,
    normalizeDataUrl,
    normalizeManifestSets,
    chooseActiveQuizSet,
    loadQuizManifest,
    getCurrentQuizSetAssetBase,
    getQuizDataUrl,
    loadQuizSetData,
    renderQuizSetSelector,
    selectQuizSet,
    applyTheme,
    toggleTheme,
    loadTheme,
    normalizeQuizMediaUrls,
    richTextParts,
    renderRichTextParts,
    renderFormattedText,
    renderQuizData,
    loadQuizContent,
});

export {
    showAppError,
    getCurrentQuizSet,
    normalizeDataUrl,
    normalizeManifestSets,
    chooseActiveQuizSet,
    loadQuizManifest,
    getCurrentQuizSetAssetBase,
    getQuizDataUrl,
    loadQuizSetData,
    renderQuizSetSelector,
    selectQuizSet,
    applyTheme,
    toggleTheme,
    loadTheme,
    normalizeQuizMediaUrls,
    richTextParts,
    renderRichTextParts,
    renderFormattedText,
    renderQuizData,
    loadQuizContent,
};
