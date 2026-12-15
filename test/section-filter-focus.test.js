import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

function createClassList(initial = []) {
    const classes = new Set(initial);
    return {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
        toggle: (name, force) => {
            if (force === undefined) {
                if (classes.has(name)) {
                    classes.delete(name);
                    return false;
                }
                classes.add(name);
                return true;
            }
            if (force) classes.add(name);
            else classes.delete(name);
            return Boolean(force);
        },
        contains: (name) => classes.has(name),
    };
}

function createElement({
    id = "",
    tagName = "DIV",
    classes = [],
    attrs = {},
    dataset = {},
    value = "",
    checked = false,
    innerHTML = "",
    textContent = "",
    children = [],
} = {}) {
    return {
        id,
        tagName,
        classList: createClassList(classes),
        style: {},
        dataset: { ...dataset },
        value,
        checked,
        disabled: false,
        innerHTML,
        textContent,
        children: [...children],
        attrs: { ...attrs },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(this.attrs, name)
                ? this.attrs[name]
                : null;
        },
        setAttribute(name, val) {
            this.attrs[name] = String(val);
        },
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        },
        querySelectorAll(selector) {
            if (selector === ".question") {
                return this.children.filter((c) => c.classList.contains("question"));
            }
            if (selector === ".question-label") {
                return this.children.filter((c) =>
                    c.classList.contains("question-label"),
                );
            }
            if (selector === ".option") {
                return this.children.filter((c) => c.classList.contains("option"));
            }
            if (selector === 'input[type="radio"], input[type="checkbox"]') {
                return this.children.filter(
                    (c) =>
                        c.tagName === "INPUT" &&
                        (c.attrs.type === "radio" || c.attrs.type === "checkbox"),
                );
            }
            if (selector === "span") {
                return this.children.filter((c) => c.tagName === "SPAN");
            }
            return [];
        },
        closest() {
            return null;
        },
        addEventListener() {},
        focus() {},
        scrollIntoView() {},
    };
}

function createQuestionElement(qId, labelText, answer = "a") {
    const optA = createElement({
        tagName: "LABEL",
        classes: ["option"],
        children: [
            createElement({
                tagName: "INPUT",
                attrs: { type: "radio", name: qId },
                value: "a",
            }),
            createElement({ tagName: "SPAN", innerHTML: `${qId}-A` }),
        ],
    });
    const optB = createElement({
        tagName: "LABEL",
        classes: ["option"],
        children: [
            createElement({
                tagName: "INPUT",
                attrs: { type: "radio", name: qId },
                value: "b",
            }),
            createElement({ tagName: "SPAN", innerHTML: `${qId}-B` }),
        ],
    });
    return createElement({
        id: qId,
        classes: ["question"],
        attrs: { "data-answer": answer },
        children: [
            createElement({
                classes: ["question-label"],
                innerHTML: labelText,
            }),
            optA,
            optB,
        ],
    });
}

function createHarness() {
    const storageMap = new Map();
    const toasts = [];
    let progressCalls = 0;

    const checkboxes = [
        createElement({
            id: "filter-sec_1",
            tagName: "INPUT",
            attrs: { type: "checkbox" },
            value: "sec_1",
            checked: true,
        }),
        createElement({
            id: "filter-sec_2",
            tagName: "INPUT",
            attrs: { type: "checkbox" },
            value: "sec_2",
            checked: true,
        }),
    ];

    const q1 = createQuestionElement("q1", "Question 1");
    const q2 = createQuestionElement("q2", "Question 2");
    const q3 = createQuestionElement("q3", "Question 3");

    const sections = [
        createElement({ id: "sec_1", classes: ["section"], children: [q1, q2] }),
        createElement({ id: "sec_2", classes: ["section"], children: [q3] }),
    ];

    const treeSections = [
        createElement({
            id: "tree-sec_1",
            classes: ["tree-section"],
            dataset: { sectionId: "sec_1" },
        }),
        createElement({
            id: "tree-sec_2",
            classes: ["tree-section"],
            dataset: { sectionId: "sec_2" },
        }),
    ];

    const normalView = createElement({ id: "normal-mode-view" });
    const focusView = createElement({ id: "focus-view" });
    const srsView = createElement({ id: "srs-view" });
    const foContainer = createElement({ classes: ["fo-container"] });
    const foBody = createElement({ id: "fo-body" });
    const foFooter = createElement({ id: "fo-footer" });
    const foNextBtn = createElement({ id: "fo-next-btn" });
    const foHint = createElement({ id: "fo-hint" });
    const foFeedback = createElement({ id: "fo-feedback" });
    const foProgressText = createElement({ id: "fo-progress-text" });
    const foProgressPct = createElement({ id: "fo-progress-pct" });
    const foProgressFill = createElement({ id: "fo-progress-fill" });
    const foCorrectCount = createElement({ id: "fo-correct-count" });
    const foWrongCount = createElement({ id: "fo-wrong-count" });
    const foLeftCount = createElement({ id: "fo-left-count" });
    const applyFilterBtn = createElement({ id: "apply-filter-btn" });
    const filterSection = createElement({
        id: "filter-section",
        classes: ["filter-section"],
    });
    const modeQuizBtn = createElement({ id: "mode-quiz-btn" });
    const modeFocusBtn = createElement({ id: "mode-focus-btn" });
    const modeFlashcardsBtn = createElement({ id: "mode-flashcards-btn" });

    const elementsById = new Map([
        ["sec_1", sections[0]],
        ["sec_2", sections[1]],
        ["q1", q1],
        ["q2", q2],
        ["q3", q3],
        ["normal-mode-view", normalView],
        ["focus-view", focusView],
        ["srs-view", srsView],
        ["fo-body", foBody],
        ["fo-footer", foFooter],
        ["fo-next-btn", foNextBtn],
        ["fo-hint", foHint],
        ["fo-feedback", foFeedback],
        ["fo-progress-text", foProgressText],
        ["fo-progress-pct", foProgressPct],
        ["fo-progress-fill", foProgressFill],
        ["fo-correct-count", foCorrectCount],
        ["fo-wrong-count", foWrongCount],
        ["fo-left-count", foLeftCount],
        ["apply-filter-btn", applyFilterBtn],
        ["filter-section", filterSection],
        ["mode-quiz-btn", modeQuizBtn],
        ["mode-focus-btn", modeFocusBtn],
        ["mode-flashcards-btn", modeFlashcardsBtn],
    ]);

    const documentStub = {
        body: { dataset: {} },
        documentElement: createElement(),
        getElementById: (id) => elementsById.get(id) || null,
        querySelector(selector) {
            if (selector === "#focus-view .fo-container") return foContainer;
            if (selector === ".filter-section") return filterSection;
            return this.querySelectorAll(selector)[0] || null;
        },
        querySelectorAll(selector) {
            if (selector === '#filter-list input[type="checkbox"]') {
                return checkboxes;
            }
            if (selector === '#filter-list input[type="checkbox"]:checked') {
                return checkboxes.filter((cb) => cb.checked);
            }
            if (selector === ".section") return sections;
            if (selector === ".tree-section") return treeSections;
            if (selector === ".fo-option") return [];
            return [];
        },
        addEventListener() {},
    };

    const localStorageStub = {
        getItem: (key) => (storageMap.has(key) ? storageMap.get(key) : null),
        setItem: (key, val) => storageMap.set(key, String(val)),
        removeItem: (key) => storageMap.delete(key),
    };

    globalThis.window = globalThis;
    globalThis.document = documentStub;
    globalThis.localStorage = localStorageStub;
    globalThis.innerWidth = 1280;
    globalThis.scrollTo = () => {};
    globalThis.addEventListener = () => {};
    globalThis.ACTIVE_QUIZ_SET_ID = "test_set";
    globalThis.showToast = (msg) => toasts.push(msg);
    globalThis.getExplanation = () => null;
    globalThis.getAutoExplanationFromFcQuestion = () => null;
    globalThis.updateQuizProgress = () => {
        progressCalls += 1;
    };

    return {
        checkboxes,
        sections,
        treeSections,
        normalView,
        focusView,
        srsView,
        foBody,
        foFooter,
        applyFilterBtn,
        modeQuizBtn,
        modeFocusBtn,
        modeFlashcardsBtn,
        toasts,
        storageMap,
        getProgressCalls: () => progressCalls,
    };
}

let harness = createHarness();

await import("../src/state/state.js");
const {
    FOCUS_STORAGE_KEY,
    LEGACY_FOCUS_STORAGE_KEY,
    loadAllFocusProgress,
} = await import("../src/storage/storage.js");
await import("../src/ui/modeRouter.js");
const { applySectionFilter } = await import("../src/ui/sectionFilter.js");
const { openFocus, maybeResumeFocusSession } = await import(
    "../src/focus/focus.js"
);

describe("section filter in quiz and focus modes + storage migration", () => {
    beforeEach(() => {
        harness = createHarness();
        globalThis.foQueue = [];
        globalThis.foIndex = 0;
        globalThis.foCorrect = 0;
        globalThis.foWrong = 0;
        globalThis.foAnswered = false;
        globalThis.foSessionInitialLength = 0;
        globalThis.foSectionIds = [];
    });

    it("applies section changes directly while focus mode is active", () => {
        openFocus();
        assert.equal(harness.focusView.classList.contains("active"), true);
        assert.equal(harness.modeFocusBtn.getAttribute("aria-pressed"), "true");
        assert.equal(harness.modeQuizBtn.getAttribute("aria-pressed"), "false");
        assert.deepEqual(globalThis.foSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.foQueue.length, 3);

        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.equal(harness.focusView.classList.contains("active"), true);
        assert.deepEqual(globalThis.foSectionIds, ["sec_2"]);
        assert.deepEqual(
            globalThis.foQueue.map((c) => c.qId),
            ["q3"],
        );
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
        assert.equal(harness.treeSections[0].style.display, "none");
        assert.equal(harness.treeSections[1].style.display, "block");
        assert.equal(harness.applyFilterBtn.classList.contains("is-dirty"), false);
        assert.equal(harness.toasts.at(-1), "Filtered: 1 of 2 sections");

        const saved = loadAllFocusProgress();
        assert.equal(saved["sec_1|sec_2"].isOpen, false);
        assert.equal(saved["sec_2"].isOpen, true);
    });

    it("preserves progress when switching away and back between sections in focus mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFocus();
        assert.deepEqual(globalThis.foSectionIds, ["sec_1"]);

        globalThis.foIndex = 1;
        globalThis.foCorrect = 1;

        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });
        assert.deepEqual(globalThis.foSectionIds, ["sec_2"]);
        assert.equal(globalThis.foIndex, 0);

        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        applySectionFilter({ announce: true });
        assert.deepEqual(globalThis.foSectionIds, ["sec_1"]);
        assert.equal(globalThis.foIndex, 1);
        assert.equal(globalThis.foCorrect, 1);
    });

    it("merges progress when expanding sections while in focus mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFocus();
        globalThis.foIndex = 1;
        globalThis.foCorrect = 1;

        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.deepEqual(globalThis.foSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.foIndex, 1);
        assert.equal(globalThis.foCorrect, 1);
        assert.equal(globalThis.foQueue.length, 3);
        assert.ok(globalThis.foQueue.some((c) => c.qId === "q3"));
    });

    it("does not disrupt the current card if the same sections are re-applied in focus mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFocus();
        const initialBody = harness.foBody.innerHTML;
        const initialQueue = [...globalThis.foQueue];

        applySectionFilter({ announce: true });

        assert.deepEqual(globalThis.foQueue, initialQueue);
        assert.equal(harness.foBody.innerHTML, initialBody);
    });

    it("falls back to all sections cleanly when applying an empty selection in focus mode", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        openFocus();
        assert.deepEqual(globalThis.foSectionIds, ["sec_2"]);

        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = false;
        applySectionFilter({ announce: true });

        assert.equal(harness.checkboxes[0].checked, true);
        assert.equal(harness.checkboxes[1].checked, true);
        assert.deepEqual(globalThis.foSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.foQueue.length, 3);
        assert.equal(harness.toasts[0], "Select at least one section.");
    });

    it("updates only quiz mode when applying a section filter outside focus mode", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.equal(harness.focusView.classList.contains("active"), false);
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
        assert.deepEqual(globalThis.foQueue, []);
    });

    it("syncs section filter checkboxes and quiz visibility when resuming a focus session", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        openFocus();
        assert.deepEqual(globalThis.foSectionIds, ["sec_2"]);

        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = true;
        harness.sections[0].style.display = "block";
        harness.sections[1].style.display = "block";
        harness.focusView.classList.remove("active");
        globalThis.foQueue = [];
        globalThis.foSectionIds = [];

        maybeResumeFocusSession();

        assert.equal(harness.focusView.classList.contains("active"), true);
        assert.deepEqual(globalThis.foSectionIds, ["sec_2"]);
        assert.equal(harness.checkboxes[0].checked, false);
        assert.equal(harness.checkboxes[1].checked, true);
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
    });

    it("migrates legacy _flashcards storage key to _focus once and removes the legacy key", () => {
        const legacyPayload = {
            sec_2: {
                sectionIds: ["sec_2"],
                queue: [{ qId: "q3" }],
                index: 0,
                correct: 1,
                wrong: 0,
                answered: false,
                sessionInitialLength: 1,
                isOpen: true,
                updatedAt: 12345,
            },
        };
        harness.storageMap.set(
            LEGACY_FOCUS_STORAGE_KEY,
            JSON.stringify(legacyPayload),
        );

        const loaded = loadAllFocusProgress();
        assert.equal(loaded.sec_2.correct, 1);
        assert.equal(harness.storageMap.has(LEGACY_FOCUS_STORAGE_KEY), false);
        assert.equal(harness.storageMap.has(FOCUS_STORAGE_KEY), true);
    });
});
