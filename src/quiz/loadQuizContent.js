function showAppError(title, detail) {
    const mount = document.getElementById("quiz-sections-mount");
    if (!mount) return;
    mount.innerHTML = `
        <div class="app-error">
            <strong>${escapeHtml(title)}</strong>
            <p>${escapeHtml(detail)}</p>
            ${window.resetQuizSourceToDefault ? `<button class="btn btn-secondary" type="button" onclick="window.resetQuizSourceToDefault()">Use bundled source</button>` : ""}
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
            "Could not load the quiz source.",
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
                `<button class="quiz-set-btn${s.id === current ? " active" : ""}" data-quiz-set-id="${escapeHtml(s.id)}"${s.id === current ? ' aria-current="true"' : ""}><span class="quiz-set-label">${escapeHtml(s.label)}</span></button>`,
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
    const root = document.documentElement;
    const isDark = root.getAttribute("data-theme") === "dark";
    const next = isDark ? "light" : "dark";
    try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (e) {}

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduceMotion) {
        applyTheme(next);
        return;
    }

    // Lamp switch: the new theme spreads out in a circle from the toggle.
    const toggle = document.getElementById("theme-toggle");
    const rect = toggle?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth;
    const y = rect ? rect.top + rect.height / 2 : 0;
    const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
    );
    root.style.setProperty("--vt-x", `${x}px`);
    root.style.setProperty("--vt-y", `${y}px`);
    root.style.setProperty("--vt-r", `${radius}px`);
    root.classList.add("vt-theme");
    const transition = document.startViewTransition(() => applyTheme(next));
    transition.finished.finally(() => root.classList.remove("vt-theme"));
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
    const rewriteAttr = (el, attr) => {
        const src = el.getAttribute(attr);
        if (
            !src ||
            /^(?:[a-z]+:|\/|#)/i.test(src) ||
            src.startsWith(base)
        ) {
            return;
        }
        el.setAttribute(attr, base + src);
    };
    root.querySelectorAll("img[src]").forEach((img) => rewriteAttr(img, "src"));
    root.querySelectorAll("audio[src], audio source[src]").forEach((el) =>
        rewriteAttr(el, "src"),
    );
    root.querySelectorAll(".question-audio").forEach((wrap) => {
        const audio = wrap.querySelector("audio");
        const missing = wrap.querySelector(".question-audio-missing");
        if (!audio || !missing || audio.dataset.errorBound) return;
        audio.dataset.errorBound = "1";
        audio.addEventListener("error", () => {
            missing.hidden = false;
        });
        audio.addEventListener("loadedmetadata", () => {
            missing.hidden = true;
        });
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

function renderQuestionAudio(question) {
    if (typeof question.audio !== "string" || !question.audio.trim()) return "";
    const title = question.audioTitle || question.audio_title || "Listening track";
    const src = escapeHtml(question.audio.trim());
    return `
        <div class="question-audio">
            <div class="question-audio-header">
                <span class="question-audio-badge">Audio</span>
                <span class="question-audio-title">${escapeHtml(title)}</span>
            </div>
            <audio class="question-audio-player" controls preload="metadata" src="${src}"></audio>
            <div class="question-audio-missing" hidden>
                Audio track not found at <code>${src}</code>. Place the audio file in the quiz set folder to enable playback.
            </div>
        </div>
    `;
}

function renderInlineEmphasis(text) {
    return escapeHtml(text)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n{2,}/g, "<br><br>")
        .replace(/\n/g, "<br>");
}

function renderClozeBlank(question, blankId) {
    const blanks = question.blanks || {};
    const blank = blanks[blankId];
    if (!blank) return escapeHtml(`{{${blankId}}}`);
    const qid = escapeHtml(question.id);
    const bid = escapeHtml(blankId);
    const inputType = blank.input || "text";
    const answersJson = escapeHtml(JSON.stringify(Array.isArray(blank.answers) ? blank.answers : []));
    const matchMode = escapeHtml(blank.matchMode || "flexible");

    if (inputType === "select") {
        const options = Array.isArray(blank.options)
            ? blank.options
            : Array.isArray(question.options)
              ? question.options
              : [];
        const optionsHtml = options
            .map((opt) => {
                const val = typeof opt === "object" && opt !== null ? opt.value ?? opt.text ?? "" : opt;
                const txt = typeof opt === "object" && opt !== null ? opt.text ?? opt.value ?? "" : opt;
                return `<option value="${escapeHtml(String(val))}">${escapeHtml(String(txt))}</option>`;
            })
            .join("");
        return `<span class="cloze-blank-wrap" data-blank-id="${bid}"><select class="cloze-select" id="${qid}-${bid}" data-blank-id="${bid}" data-blank-input="select" data-answers="${answersJson}" aria-label="Choose answer for ${bid}"><option value="">— choose —</option>${optionsHtml}</select><span class="cloze-blank-badge" aria-hidden="true"></span><span class="cloze-blank-correction" hidden></span></span>`;
    }

    if (inputType === "bank") {
        return `<span class="cloze-blank-wrap" data-blank-id="${bid}"><button type="button" class="cloze-slot" id="${qid}-${bid}" data-blank-id="${bid}" data-blank-input="bank" data-answers="${answersJson}" data-value="" aria-label="Word bank slot ${bid}"><span class="cloze-slot-text">...</span></button><span class="cloze-blank-badge" aria-hidden="true"></span><span class="cloze-blank-correction" hidden></span></span>`;
    }

    const canonical = Array.isArray(blank.answers) && blank.answers[0] ? String(blank.answers[0]) : "";
    const size = Number.isFinite(blank.size)
        ? Math.max(4, Math.min(60, Math.round(blank.size)))
        : Math.max(7, Math.min(44, canonical.length + 3));
    const placeholder = escapeHtml(blank.placeholder || "");
    return `<span class="cloze-blank-wrap" data-blank-id="${bid}"><input type="text" class="cloze-input" id="${qid}-${bid}" data-blank-id="${bid}" data-blank-input="text" data-answers="${answersJson}" data-match-mode="${matchMode}" size="${size}" style="--cloze-ch: ${size}ch" placeholder="${placeholder}" autocomplete="off" spellcheck="false" aria-label="Fill blank ${bid}" /><span class="cloze-blank-badge" aria-hidden="true"></span><span class="cloze-blank-correction" hidden></span></span>`;
}

function renderClozeTemplate(question, template) {
    const raw = String(template || "");
    const parts = raw.split(/(\{\{[A-Za-z0-9_-]+\}\})/g);
    return parts
        .map((part) => {
            const match = part.match(/^\{\{([A-Za-z0-9_-]+)\}\}$/);
            if (match) return renderClozeBlank(question, match[1]);
            return renderInlineEmphasis(part);
        })
        .join("");
}

function renderClozeWordBank(question) {
    if (!Array.isArray(question.wordBank) || question.wordBank.length === 0) return "";
    const blanks = Object.values(question.blanks || {});
    const hasBankSlots = blanks.some((b) => b && b.input === "bank");
    const mode = question.wordBankMode || (hasBankSlots ? "slots" : "reference");
    const reusable = question.wordBankReusable ? ' data-bank-reusable="true"' : "";

    if (mode === "slots") {
        const chips = question.wordBank
            .map(
                (word, idx) =>
                    `<button type="button" class="cloze-bank-chip" draggable="true" data-bank-value="${escapeHtml(String(word))}" data-bank-idx="${idx}">${escapeHtml(String(word))}</button>`,
            )
            .join("");
        return `
            <div class="cloze-word-bank cloze-word-bank-slots"${reusable}>
                <div class="cloze-word-bank-hint">Click a word (or drag it) to place it into a gap. Click a filled gap to remove it.</div>
                <div class="cloze-word-bank-chips">${chips}</div>
            </div>
        `;
    }

    const items = question.wordBank
        .map((word) => `<span class="cloze-bank-ref-item">${escapeHtml(String(word))}</span>`)
        .join("");
    return `
        <div class="cloze-word-bank cloze-word-bank-reference">
            ${items}
        </div>
    `;
}

function renderClozeReading(question) {
    const reading = question.reading;
    if (!reading) return "";
    const paragraphs = Array.isArray(reading) ? reading : [reading];
    const itemsHtml = paragraphs
        .map((entry) => {
            if (typeof entry === "string") {
                return `<p class="cloze-reading-para">${renderInlineEmphasis(entry)}</p>`;
            }
            if (entry && typeof entry === "object") {
                const heading = entry.heading
                    ? `<div class="cloze-reading-heading">${escapeHtml(entry.heading)}</div>`
                    : "";
                const text = entry.text
                    ? `<p class="cloze-reading-para">${renderInlineEmphasis(entry.text)}</p>`
                    : "";
                return `${heading}${text}`;
            }
            return "";
        })
        .join("");
    return `<div class="cloze-reading-box">${itemsHtml}</div>`;
}

function renderClozeQuestion(question, labelHtml, audioHtml, imageHtml, feedback) {
    const layout = question.layout || "list";
    const readingHtml = renderClozeReading(question);
    const wordBankHtml = renderClozeWordBank(question);
    const items = Array.isArray(question.items) ? question.items : [];
    let bodyHtml = "";

    if (layout === "photo_rows") {
        bodyHtml = items
            .map((item) => {
                const imgHtml = item.image
                    ? `<div class="cloze-photo-thumb"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt || "")}" loading="lazy" /></div>`
                    : "";
                const prefixHtml = item.prefix
                    ? `<span class="cloze-item-prefix">${escapeHtml(item.prefix)}</span>`
                    : "";
                return `
                    <div class="cloze-photo-row">
                        ${imgHtml}
                        <div class="cloze-photo-control">${prefixHtml}${renderClozeTemplate(question, item.template)}</div>
                    </div>
                `;
            })
            .join("");
    } else if (layout === "photo_grid") {
        bodyHtml = items
            .map((item) => {
                const imgHtml = item.image
                    ? `<div class="cloze-photo-card-img"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt || "")}" loading="lazy" /></div>`
                    : "";
                const prefixHtml = item.prefix
                    ? `<span class="cloze-photo-card-num">${escapeHtml(item.prefix)}</span>`
                    : "";
                const captionHtml = item.staticNote
                    ? `<span class="cloze-static-example">${escapeHtml(item.staticNote)}</span>`
                    : renderClozeTemplate(question, item.template);
                return `
                    <div class="cloze-photo-card">
                        ${imgHtml}
                        <div class="cloze-photo-card-caption">${prefixHtml}${captionHtml}</div>
                    </div>
                `;
            })
            .join("");
    } else if (layout === "passage") {
        bodyHtml = items
            .map((item) => {
                const heading = item.heading
                    ? `<div class="cloze-subheading">${escapeHtml(item.heading)}</div>`
                    : "";
                const para = item.template
                    ? `<p class="cloze-paragraph">${renderClozeTemplate(question, item.template)}</p>`
                    : "";
                return `${heading}${para}`;
            })
            .join("");
    } else {
        bodyHtml = items
            .map((item) => {
                const headingHtml = item.heading
                    ? `<div class="cloze-list-heading">${escapeHtml(item.heading)}</div>`
                    : "";
                const prefixHtml = item.prefix
                    ? `<span class="cloze-item-prefix">${escapeHtml(item.prefix)}</span>`
                    : "";
                const rowHtml = item.template
                    ? `<div class="cloze-item">${prefixHtml}<div class="cloze-item-content">${renderClozeTemplate(question, item.template)}</div></div>`
                    : "";
                return `${headingHtml}${rowHtml}`;
            })
            .join("");
    }

    return `
        <div class="question question-cloze" id="${escapeHtml(question.id)}" data-question-type="cloze" data-answer="cloze">
            <div class="question-label">${labelHtml}</div>
            ${audioHtml}
            ${imageHtml}
            ${readingHtml}
            ${wordBankHtml}
            <div class="cloze-body cloze-layout-${escapeHtml(layout)}">${bodyHtml}</div>
            ${feedback}
        </div>
    `;
}

function deterministicShuffleTokens(tokens, seedStr) {
    const indexed = tokens.map((token, tokenIdx) => ({ token: String(token), tokenIdx }));
    if (indexed.length < 2) return indexed;
    let hash = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
        hash ^= seedStr.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    const nextRand = () => {
        hash += 0x6d2b79f5;
        let t = hash;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const arr = [...indexed];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const sameOrder = arr.every((entry, idx) => entry.token === tokens[idx]);
    if (sameOrder) {
        [arr[0], arr[arr.length - 1]] = [arr[arr.length - 1], arr[0]];
    }
    return arr;
}

function renderWordOrderQuestion(question, labelHtml, audioHtml, imageHtml, feedback) {
    const qid = escapeHtml(question.id);
    const items = Array.isArray(question.items) ? question.items : [];
    const itemsHtml = items
        .map((item, idx) => {
            const itemId = escapeHtml(item.id || `s${idx + 1}`);
            const tokens = Array.isArray(item.tokens) ? item.tokens.map(String) : [];
            const shuffled = deterministicShuffleTokens(tokens, `${question.id}:${item.id || idx}`);
            const prefix = escapeHtml(item.prefix || `${idx + 1}.`);
            const expectedJson = escapeHtml(JSON.stringify(tokens));
            const tilesHtml = shuffled
                .map(
                    ({ token, tokenIdx }) =>
                        `<button type="button" class="word-order-tile" draggable="true" data-token-idx="${tokenIdx}" data-token="${escapeHtml(token)}">${escapeHtml(token)}</button>`,
                )
                .join("");
            return `
                <div class="word-order-item" id="${qid}-${itemId}" data-order-item-id="${itemId}" data-expected="${expectedJson}">
                    <div class="word-order-item-head">
                        <span class="word-order-prefix">${prefix}</span>
                        <button type="button" class="word-order-reset-btn" data-order-reset title="Reset sentence">↺ Reset</button>
                    </div>
                    <div class="word-order-tray" data-order-tray aria-label="Ordered sentence ${prefix}">
                        <span class="word-order-tray-placeholder">Click or drag words below in the correct order...</span>
                    </div>
                    <div class="word-order-pool" data-order-pool aria-label="Word bank for ${prefix}">${tilesHtml}</div>
                    <div class="word-order-item-feedback" hidden></div>
                </div>
            `;
        })
        .join("");

    return `
        <div class="question question-word-order" id="${qid}" data-question-type="word_order" data-answer="word_order">
            <div class="question-label">${labelHtml}</div>
            ${audioHtml}
            ${imageHtml}
            <div class="word-order-list">${itemsHtml}</div>
            ${feedback}
        </div>
    `;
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
                    <input type="${inputType}" name="${escapeHtml(question.id)}" value="${value}" /><span class="option-answer"><span class="answer-ink">${label}</span></span>
                </label>
            `;
        })
        .join("");
}

function renderQuestion(question) {
    const labelHtml = richText(question, "label", "labelHtml");
    const audioHtml = renderQuestionAudio(question);
    const imageHtml = renderQuestionImage(question);
    const feedback = `<div class="feedback" id="${escapeHtml(question.id)}-fb"></div>`;

    if (question.type === "cloze") {
        return renderClozeQuestion(question, labelHtml, audioHtml, imageHtml, feedback);
    }

    if (question.type === "word_order") {
        return renderWordOrderQuestion(question, labelHtml, audioHtml, imageHtml, feedback);
    }

    if (question.type === "mcq" || question.type === "mcq_multi") {
        const answer = Array.isArray(question.answer)
            ? question.answer.join(",")
            : question.answer || "";
        const inputType = question.type === "mcq_multi" ? "checkbox" : "radio";
        return `
            <div class="question" id="${escapeHtml(question.id)}" data-answer="${escapeHtml(answer)}">
                <div class="question-label">${labelHtml}</div>
                ${audioHtml}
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
            ${audioHtml}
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

    const questionCount = data.sections.reduce(
        (sum, section) =>
            sum + (Array.isArray(section.questions) ? section.questions.length : 0),
        0,
    );
    const setLabel = getCurrentQuizSet()?.label;
    const title = data.title || setLabel || "Quiz";
    mount.innerHTML = `
        <header class="quiz-heading">
            ${setLabel && setLabel !== title ? `<span class="quiz-heading-kicker">${escapeHtml(setLabel)}</span>` : ""}
            <h1>${escapeHtml(title)}</h1>
            <div class="quiz-heading-meta">
                <span>${data.sections.length} ${data.sections.length === 1 ? "section" : "sections"}</span>
                <span>${questionCount} ${questionCount === 1 ? "question" : "questions"}</span>
            </div>
        </header>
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
