const MARKER_BUTTON_SELECTOR = [
    ".btn",
    ".top-bar-btn",
    ".apply-filter-btn",
    ".source-settings-btn",
    ".fo-btn",
    ".fo-submit-text",
    ".sr-btn",
].join(",");

const SKIP_MARKER_SELECTOR = [
    ".theme-toggle",
    ".icon-btn",
    ".mode-switch-btn",
    ".quiz-editor-btn",
    ".quiz-editor-mini-btn",
    ".quiz-editor-close",
    ".quiz-editor-list-item",
    ".fo-close",
    ".sr-close",
    ".sr-toggle-btn",
].join(",");

const SHAPE_VARIANTS = [
    { top: [0.2, -1.8, 0.5], bottom: [-0.4, 1.4, -0.8], left: 0.4, right: -0.5, highlight: [0.5], highlightStyle: "single-swipe" },
    { top: [-1.2, 0.8, -0.4], bottom: [1.1, -1.5, 0.3], left: -0.6, right: 0.2, highlight: [-1.2, 1.6], highlightStyle: "double-swipe" },
    { top: [0.9, -0.6, 1.2], bottom: [-1.4, 0.4, 1.0], left: 0.9, right: -0.8, highlight: [1.1], highlightStyle: "chunky" },
    { top: [-0.5, -1.3, 0.9], bottom: [0.6, 1.2, -0.7], left: -0.2, right: 0.7, highlight: [-0.4], highlightStyle: "broken" },
    { top: [1.0, 0.1, -1.1], bottom: [-0.8, 1.5, 0.1], left: 0.5, right: 0.5, highlight: [-1.8], highlightStyle: "diagonal" },
    { top: [-1.5, 1.0, -0.1], bottom: [1.2, -0.9, 1.4], left: -0.8, right: -0.1, highlight: [0.9], highlightStyle: "underline" },
    { top: [0.4, -0.9, -1.6], bottom: [0.2, 1.0, -1.1], left: 1.0, right: -0.4, highlight: [-0.8], highlightStyle: "wide" },
    { top: [-0.9, 0.5, 1.3], bottom: [-1.2, 0.7, 1.1], left: -0.4, right: 0.9, highlight: [1.7], highlightStyle: "scribble" },
    { top: [1.4, -0.4, 0.2], bottom: [0.8, -1.4, 0.5], left: 0.2, right: -1.0, highlight: [-1.4, 1.4], highlightStyle: "staggered" },
    { top: [-0.3, 1.3, -1.0], bottom: [-0.5, 1.6, -1.2], left: 0.8, right: 0.3, highlight: [-1.0, 1.6], highlightStyle: "blob" },
];

function markerSvgTemplate(id, seed) {
    return `
        <svg class="marker-button__svg" viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <defs>
                <filter id="marker-wobble-${id}" x="-8%" y="-18%" width="116%" height="136%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.035 0.11" numOctaves="2" seed="${seed}" result="noise" />
                    <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.25" xChannelSelector="R" yChannelSelector="G" />
                </filter>
            </defs>
            <path class="marker-button__fill" />
            <g class="marker-button__highlight-group"></g>
            <path class="marker-button__outline" filter="url(#marker-wobble-${id})" pathLength="1" />
            <g class="marker-button__pressure-group"></g>
        </svg>
    `;
}

function buildButtonShape(button, variant) {
    const box = button.getBoundingClientRect();
    const width = Math.max(Math.round(box.width || button.offsetWidth || 120), 44);
    const height = Math.max(Math.round(box.height || button.offsetHeight || 44), 34);
    const pad = Math.max(4, Math.min(8, height * 0.13));
    const radius = Math.min((height - pad * 2) / 2, width * 0.24);
    const left = pad + variant.left;
    const right = width - pad + variant.right;
    const top = pad;
    const bottom = height - pad;
    const mid = height / 2;
    const topA = top + variant.top[0];
    const topB = top + variant.top[1];
    const topC = top + variant.top[2];
    const bottomA = bottom + variant.bottom[0];
    const bottomB = bottom + variant.bottom[1];
    const bottomC = bottom + variant.bottom[2];
    const leftMid = left + variant.left;
    const rightMid = right + variant.right;

    const outline = [
        `M ${left + radius},${topA}`,
        `C ${width * 0.34},${topB} ${width * 0.66},${topC} ${right - radius},${topA}`,
        `C ${right - radius * 0.24},${topA} ${rightMid},${top + radius * 0.32} ${rightMid},${mid}`,
        `C ${rightMid},${bottom - radius * 0.32} ${right - radius * 0.24},${bottomA} ${right - radius},${bottomA}`,
        `C ${width * 0.68},${bottomB} ${width * 0.34},${bottomC} ${left + radius},${bottomA}`,
        `C ${left + radius * 0.22},${bottomA} ${leftMid},${bottom - radius * 0.3} ${leftMid},${mid}`,
        `C ${leftMid},${top + radius * 0.3} ${left + radius * 0.22},${topA} ${left + radius},${topA}`,
        "Z",
    ].join(" ");

    const pressure = [
        `M ${left + radius * 0.35},${top + radius * 0.42} C ${width * 0.24},${top - 1.2} ${width * 0.47},${top - 0.7} ${width * 0.62},${top + 0.4}`,
        `M ${right - radius * 0.12},${top + radius * 0.55} C ${right + 0.6},${mid - radius * 0.45} ${right - 0.4},${mid + radius * 0.35} ${right - radius * 0.16},${bottom - radius * 0.35}`,
    ];

    const highlight = buildHighlightPaths({
        bottom,
        height,
        left,
        mid,
        radius,
        right,
        style: variant.highlightStyle,
        offsets: variant.highlight,
        width,
    });

    return { width, height, outline, pressure, highlight };
}

function markerPath(d, className = "") {
    return { d, className };
}

function swipePath({ left, right, radius, width, y, wobble = -1, start = 0.6, end = 0.5 }) {
    return `M ${left + radius * start},${y} C ${width * 0.25},${y - 6 * wobble} ${width * 0.38},${y + 8 * wobble} ${width * 0.52},${y} C ${width * 0.67},${y - 5 * wobble} ${width * 0.82},${y + 3 * wobble} ${right - radius * end},${y - 1 * wobble}`;
}

function buildHighlightPaths({ bottom, height, left, mid, radius, right, style, offsets, width }) {
    const firstY = mid + (offsets[0] || 0);
    const secondY = mid + (offsets[1] || 2.2);
    const innerLeft = left + radius * 0.48;
    const innerRight = right - radius * 0.48;

    switch (style) {
        case "double-swipe":
            return [
                markerPath(swipePath({ left, right, radius, width, y: firstY, wobble: -1 }), "marker-button__highlight--thin"),
                markerPath(swipePath({ left, right, radius, width, y: secondY, wobble: 1, start: 0.35, end: 0.25 })),
            ];
        case "chunky":
            return [
                markerPath(`M ${innerLeft},${firstY - 2} C ${width * 0.22},${firstY - 9} ${width * 0.38},${firstY + 7} ${width * 0.5},${firstY - 1} C ${width * 0.66},${firstY - 10} ${width * 0.8},${firstY + 8} ${innerRight},${firstY + 1}`, "marker-button__highlight--fat"),
                markerPath(`M ${left + radius * 0.25},${firstY + 6} C ${width * 0.34},${firstY + 2} ${width * 0.56},${firstY + 9} ${right - radius * 0.72},${firstY + 4}`, "marker-button__highlight--thin"),
            ];
        case "broken":
            return [
                markerPath(`M ${innerLeft},${firstY} C ${width * 0.2},${firstY - 4} ${width * 0.3},${firstY + 3} ${width * 0.43},${firstY - 1}`, "marker-button__highlight--short marker-button__highlight--delay-1"),
                markerPath(`M ${width * 0.38},${firstY + 1} C ${width * 0.48},${firstY - 5} ${width * 0.58},${firstY + 5} ${width * 0.71},${firstY}`, "marker-button__highlight--short marker-button__highlight--delay-2"),
                markerPath(`M ${width * 0.66},${firstY - 1} C ${width * 0.76},${firstY + 4} ${width * 0.85},${firstY - 4} ${innerRight},${firstY + 1}`, "marker-button__highlight--short marker-button__highlight--delay-3"),
            ];
        case "diagonal":
            return [
                markerPath(`M ${innerLeft},${firstY + 7} C ${width * 0.27},${firstY - 2} ${width * 0.46},${firstY - 8} ${width * 0.62},${firstY - 4} C ${width * 0.76},${firstY - 1} ${width * 0.86},${firstY - 8} ${innerRight},${firstY - 12}`),
            ];
        case "underline": {
            const y = Math.min(bottom - radius * 0.28, height - 9);
            return [
                markerPath(`M ${innerLeft},${y} C ${width * 0.25},${y + 2} ${width * 0.42},${y - 4} ${width * 0.57},${y - 1} C ${width * 0.72},${y + 3} ${width * 0.83},${y - 2} ${innerRight},${y}`),
            ];
        }
        case "wide":
            return [
                markerPath(swipePath({ left, right, radius, width, y: firstY - 4, wobble: -1, start: 0.2, end: 0.2 }), "marker-button__highlight--wide"),
                markerPath(swipePath({ left, right, radius, width, y: firstY + 6, wobble: 1, start: 0.42, end: 0.42 }), "marker-button__highlight--thin"),
            ];
        case "scribble":
            return [
                markerPath(`M ${innerLeft},${firstY + 1} C ${width * 0.18},${firstY - 8} ${width * 0.25},${firstY + 9} ${width * 0.34},${firstY - 1} C ${width * 0.43},${firstY - 11} ${width * 0.49},${firstY + 10} ${width * 0.58},${firstY} C ${width * 0.68},${firstY - 9} ${width * 0.75},${firstY + 7} ${innerRight},${firstY - 2}`, "marker-button__highlight--thin"),
                markerPath(`M ${left + radius * 0.9},${firstY + 6} C ${width * 0.3},${firstY + 11} ${width * 0.45},${firstY + 2} ${width * 0.62},${firstY + 8} C ${width * 0.76},${firstY + 13} ${width * 0.85},${firstY + 3} ${right - radius * 0.8},${firstY + 7}`, "marker-button__highlight--thin"),
            ];
        case "staggered":
            return [
                markerPath(`M ${innerLeft},${firstY} C ${width * 0.25},${firstY - 6} ${width * 0.38},${firstY + 5} ${width * 0.52},${firstY - 1}`, "marker-button__highlight--thin"),
                markerPath(`M ${width * 0.35},${secondY} C ${width * 0.52},${secondY + 6} ${width * 0.7},${secondY - 7} ${innerRight},${secondY}`, "marker-button__highlight--fat"),
            ];
        case "blob":
            return [
                markerPath(`M ${innerLeft},${firstY + 2} C ${width * 0.19},${firstY - 12} ${width * 0.31},${firstY + 12} ${width * 0.43},${firstY - 2} C ${width * 0.54},${firstY - 15} ${width * 0.63},${firstY + 14} ${width * 0.74},${firstY} C ${width * 0.84},${firstY - 8} ${width * 0.9},${firstY + 7} ${innerRight},${firstY + 1}`, "marker-button__highlight--fat"),
            ];
        case "single-swipe":
        default:
            return [markerPath(swipePath({ left, right, radius, width, y: firstY, wobble: -1 }))];
    }
}

function setVariant(button, variant) {
    const svg = button.querySelector(".marker-button__svg");
    const fill = button.querySelector(".marker-button__fill");
    const outline = button.querySelector(".marker-button__outline");
    const highlightGroup = button.querySelector(".marker-button__highlight-group");
    const pressureGroup = button.querySelector(".marker-button__pressure-group");
    if (!svg || !fill || !outline || !highlightGroup || !pressureGroup) return;
    const shape = buildButtonShape(button, variant);

    svg.setAttribute("viewBox", `0 0 ${shape.width} ${shape.height}`);
    fill.setAttribute("d", shape.outline);
    outline.setAttribute("d", shape.outline);
    highlightGroup.innerHTML = shape.highlight
        .map((path) => `<path class="marker-button__highlight ${path.className}" d="${path.d}" pathLength="1" />`)
        .join("");
    pressureGroup.innerHTML = shape.pressure
        .map((path) => `<path class="marker-button__pressure" d="${path}" pathLength="1" />`)
        .join("");
}

function refreshCurrentVariant(button) {
    const variantIndex = Number(button.dataset.markerVariant || 0);
    const variant = SHAPE_VARIANTS[variantIndex] || SHAPE_VARIANTS[0];
    setVariant(button, variant);
}

function chooseVariant(button) {
    const previous = Number(button.dataset.markerVariant || -1);
    let next = Math.floor(Math.random() * SHAPE_VARIANTS.length);
    if (SHAPE_VARIANTS.length > 1 && next === previous) {
        next = (next + 1 + Math.floor(Math.random() * (SHAPE_VARIANTS.length - 1))) % SHAPE_VARIANTS.length;
    }
    button.dataset.markerVariant = String(next);
    setVariant(button, SHAPE_VARIANTS[next]);
}

function restartDraw(button) {
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return;
    chooseVariant(button);
    button.classList.remove("marker-button--draw");
    void button.offsetWidth;
    button.classList.add("marker-button--draw");
}

const buttonObservers = new WeakMap();

function disconnectButtonObservers(node) {
    if (!(node instanceof HTMLElement)) return;
    const targets = node.matches?.(".marker-button")
        ? [node]
        : Array.from(node.querySelectorAll?.(".marker-button") || []);
    targets.forEach((btn) => {
        if (btn.isConnected) return;
        const ro = buttonObservers.get(btn);
        if (ro) {
            ro.disconnect();
            buttonObservers.delete(btn);
        }
    });
}

function enhanceButton(button) {
    if (!(button instanceof HTMLButtonElement)) return;
    if (button.matches(SKIP_MARKER_SELECTOR)) return;
    if (button.classList.contains("marker-button")) return;

    button.classList.add("marker-button");
    const content = document.createElement("span");
    content.className = "marker-button__content";
    while (button.firstChild) {
        content.appendChild(button.firstChild);
    }

    const markerId = globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID().slice(0, 8)
        : String(Math.floor(Math.random() * 100000));
    const markerSeed = 1 + Math.floor(Math.random() * 9999);
    button.insertAdjacentHTML("afterbegin", markerSvgTemplate(markerId, markerSeed));
    button.appendChild(content);
    chooseVariant(button);
    requestAnimationFrame(() => refreshCurrentVariant(button));

    if ("ResizeObserver" in window) {
        const resizeObserver = new ResizeObserver(() => {
            refreshCurrentVariant(button);
        });
        resizeObserver.observe(button);
        buttonObservers.set(button, resizeObserver);
    }

    button.addEventListener("pointerenter", () => restartDraw(button));
    button.addEventListener("focus", () => restartDraw(button));
    button.addEventListener("animationend", (event) => {
        if (event.animationName === "marker-highlight-draw") {
            button.classList.remove("marker-button--draw");
        }
    });
}

function setButtonLabel(button, text) {
    const content = button.querySelector(".marker-button__content");
    if (content) {
        content.textContent = text;
    } else {
        button.textContent = text;
    }
}

function enhanceMarkerButtons(root = document) {
    if (root instanceof HTMLButtonElement && root.matches(MARKER_BUTTON_SELECTOR)) {
        enhanceButton(root);
        return;
    }

    root.querySelectorAll?.(MARKER_BUTTON_SELECTOR).forEach(enhanceButton);
}

document.addEventListener("DOMContentLoaded", () => {
    enhanceMarkerButtons();

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.removedNodes.forEach((node) => {
                if (node instanceof HTMLElement) disconnectButtonObservers(node);
            });
            mutation.addedNodes.forEach((node) => {
                if (node instanceof HTMLElement) enhanceMarkerButtons(node);
            });
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
    });
});

Object.assign(window, { setButtonLabel });

export { setButtonLabel };
