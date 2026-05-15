const MARKER_BUTTON_SELECTOR = [
    ".btn",
    ".top-bar-btn",
    ".shortcut-settings-btn",
    ".filter-actions button",
    ".apply-filter-btn",
    ".quiz-set-btn",
    ".fc-btn",
    ".fc-submit-text",
].join(",");

const SKIP_MARKER_SELECTOR = [
    ".theme-toggle",
    ".close-sidebar",
    ".fc-close",
    ".quiz-editor-close",
    ".quiz-editor-mini-btn",
].join(",");

const MARKER_VARIANTS = [
    {
        outline: "M7,49 C7,18 17,8 47,8 C68,8 89,7 94,17 C98,25 97,72 92,82 C86,92 20,92 10,82 C4,72 5,58 7,49 Z",
        pressure: ["M8,48 C8,22 17,10 43,9", "M56,8 C78,8 91,8 95,23"],
        highlight: ["M12,53 C28,47 44,50 58,47 C75,44 87,47 92,51"],
    },
    {
        outline: "M8,50 C6,27 14,10 36,8 C54,7 84,8 92,17 C98,25 97,66 94,78 C90,91 73,92 52,91 C31,90 14,94 8,80 C4,69 8,58 8,50 Z",
        pressure: ["M7,58 C7,77 14,88 34,90", "M65,91 C83,91 92,86 94,75"],
        highlight: ["M11,48 C23,51 31,45 45,48 C58,51 68,42 89,47"],
    },
    {
        outline: "M9,45 C9,20 20,8 44,8 C61,8 82,6 91,17 C98,25 96,53 95,71 C94,87 83,92 62,92 C42,92 18,93 10,82 C3,72 8,56 9,45 Z",
        pressure: ["M10,42 C10,19 24,8 48,8", "M93,26 C96,41 96,60 94,74"],
        highlight: ["M12,58 C27,44 38,60 53,48 C67,37 78,57 91,45"],
    },
    {
        outline: "M7,47 C6,29 9,15 27,10 C44,5 77,8 89,13 C98,21 96,41 96,59 C96,82 88,91 66,92 C46,92 25,91 13,86 C4,80 6,62 7,47 Z",
        pressure: ["M15,13 C34,6 66,7 84,12", "M7,62 C5,76 10,84 22,88"],
        highlight: ["M12,51 C25,45 41,44 53,50 C68,58 78,48 91,52"],
    },
    {
        outline: "M8,49 C7,31 12,12 32,9 C51,7 78,7 90,15 C98,25 96,72 91,81 C83,94 21,92 11,84 C3,77 7,63 8,49 Z",
        pressure: ["M9,48 C8,33 11,18 25,12", "M37,9 C59,7 79,8 89,14"],
        highlight: ["M13,45 C30,47 42,53 56,47 C69,41 80,42 90,47", "M15,58 C34,56 50,60 70,54 C79,52 86,54 91,57"],
    },
    {
        outline: "M9,52 C8,35 9,17 28,10 C41,5 79,7 90,16 C99,25 97,56 94,74 C91,91 78,93 56,91 C33,89 17,95 9,82 C3,72 8,60 9,52 Z",
        pressure: ["M93,22 C98,35 96,64 93,76", "M13,86 C25,94 47,90 64,91"],
        highlight: ["M12,55 C23,61 34,42 48,52 C64,63 73,42 91,54"],
    },
    {
        outline: "M8,47 C8,24 18,9 41,8 C60,7 85,8 92,16 C99,25 97,72 91,82 C83,94 36,91 19,90 C8,88 4,75 6,60 C7,55 8,51 8,47 Z",
        pressure: ["M7,45 C8,22 19,9 40,8", "M52,8 C72,7 87,9 93,18"],
        highlight: ["M12,46 C25,44 31,51 43,48 C55,45 62,54 73,50 C82,47 88,49 93,51"],
    },
    {
        outline: "M9,51 C8,30 14,13 34,9 C49,6 83,7 91,16 C99,26 97,66 94,78 C88,93 66,91 48,92 C28,93 13,90 8,81 C3,72 8,61 9,51 Z",
        pressure: ["M9,36 C12,18 23,10 42,8", "M58,91 C76,91 89,89 94,77"],
        highlight: ["M12,50 C21,43 31,44 42,50 C55,58 66,53 75,47 C82,42 88,43 92,46"],
    },
    {
        outline: "M8,48 C7,29 13,12 31,9 C53,6 78,8 90,15 C99,25 96,49 96,66 C96,85 86,92 68,92 C45,92 21,92 11,83 C4,76 7,60 8,48 Z",
        pressure: ["M11,81 C19,91 42,92 65,91", "M82,11 C91,14 96,21 96,34"],
        highlight: ["M13,59 C26,53 38,55 48,58 C62,63 76,50 91,55"],
    },
    {
        outline: "M7,50 C7,27 15,10 38,8 C54,7 82,7 91,15 C99,24 97,62 94,77 C91,90 77,93 58,92 C37,91 18,93 10,84 C2,75 6,61 7,50 Z",
        pressure: ["M7,52 C6,31 14,12 35,9", "M46,8 C67,7 86,8 93,18"],
        highlight: ["M12,48 C24,56 36,40 49,48 C62,55 73,43 90,49", "M14,57 C31,62 48,54 63,58 C75,61 83,56 91,60"],
    },
];

function markerSvgTemplate(id) {
    return `
        <svg class="marker-button__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <defs>
                <filter id="marker-wobble-${id}" x="-8%" y="-18%" width="116%" height="136%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.035 0.11" numOctaves="2" seed="${id}" result="noise" />
                    <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.25" xChannelSelector="R" yChannelSelector="G" />
                </filter>
            </defs>
            <g class="marker-button__highlight-group"></g>
            <path class="marker-button__outline" filter="url(#marker-wobble-${id})" pathLength="1" />
            <g class="marker-button__pressure-group"></g>
        </svg>
    `;
}

function setVariant(button, variant) {
    const outline = button.querySelector(".marker-button__outline");
    const highlightGroup = button.querySelector(".marker-button__highlight-group");
    const pressureGroup = button.querySelector(".marker-button__pressure-group");
    if (!outline || !highlightGroup || !pressureGroup) return;

    outline.setAttribute("d", variant.outline);
    highlightGroup.innerHTML = variant.highlight
        .map((path) => `<path class="marker-button__highlight" d="${path}" pathLength="1" />`)
        .join("");
    pressureGroup.innerHTML = variant.pressure
        .map((path) => `<path class="marker-button__pressure" d="${path}" pathLength="1" />`)
        .join("");
}

function chooseVariant(button) {
    const previous = Number(button.dataset.markerVariant || -1);
    let next = Math.floor(Math.random() * MARKER_VARIANTS.length);
    if (MARKER_VARIANTS.length > 1 && next === previous) {
        next = (next + 1 + Math.floor(Math.random() * (MARKER_VARIANTS.length - 1))) % MARKER_VARIANTS.length;
    }
    button.dataset.markerVariant = String(next);
    setVariant(button, MARKER_VARIANTS[next]);
}

function restartDraw(button) {
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return;
    chooseVariant(button);
    button.classList.remove("marker-button--draw");
    void button.offsetWidth;
    button.classList.add("marker-button--draw");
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
    button.insertAdjacentHTML("afterbegin", markerSvgTemplate(markerId));
    button.appendChild(content);
    chooseVariant(button);

    button.addEventListener("pointerenter", () => restartDraw(button));
    button.addEventListener("focus", () => restartDraw(button));
    button.addEventListener("animationend", (event) => {
        if (event.animationName === "marker-highlight-draw") {
            button.classList.remove("marker-button--draw");
        }
    });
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
