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
    const el = {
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
                    (c) => c.tagName === "INPUT" && (c.attrs.type === "radio" || c.attrs.type === "checkbox"),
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
    return el;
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
    const flashcardView = createElement({ id: "flashcard-view" });
    const fcContainer = createElement({ classes: ["fc-container"] });
    const fcBody = createElement({ id: "fc-body" });
    const fcFooter = createElement({ id: "fc-footer" });
    const fcNextBtn = createElement({ id: "fc-next-btn" });
    const fcHint = createElement({ id: "fc-hint" });
    const fcFeedback = createElement({ id: "fc-feedback" });
    const fcProgressText = createElement({ id: "fc-progress-text" });
    const fcProgressPct = createElement({ id: "fc-progress-pct" });
    const fcProgressFill = createElement({ id: "fc-progress-fill" });
    const fcCorrectCount = createElement({ id: "fc-correct-count" });
    const fcWrongCount = createElement({ id: "fc-wrong-count" });
    const fcLeftCount = createElement({ id: "fc-left-count" });
    const applyFilterBtn = createElement({ id: "apply-filter-btn" });
    const filterSection = createElement({
        id: "filter-section",
        classes: ["filter-section"],
    });

    const elementsById = new Map([
        ["sec_1", sections[0]],
        ["sec_2", sections[1]],
        ["q1", q1],
        ["q2", q2],
        ["q3", q3],
        ["normal-mode-view", normalView],
        ["flashcard-view", flashcardView],
        ["fc-body", fcBody],
        ["fc-footer", fcFooter],
        ["fc-next-btn", fcNextBtn],
        ["fc-hint", fcHint],
        ["fc-feedback", fcFeedback],
        ["fc-progress-text", fcProgressText],
        ["fc-progress-pct", fcProgressPct],
        ["fc-progress-fill", fcProgressFill],
        ["fc-correct-count", fcCorrectCount],
        ["fc-wrong-count", fcWrongCount],
        ["fc-left-count", fcLeftCount],
        ["apply-filter-btn", applyFilterBtn],
        ["filter-section", filterSection],
    ]);

    const documentStub = {
        body: { dataset: {} },
        documentElement: createElement(),
        getElementById: (id) => elementsById.get(id) || null,
        querySelector(selector) {
            if (selector === "#flashcard-view .fc-container") return fcContainer;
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
            if (selector === ".fc-option") return [];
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
        flashcardView,
        fcBody,
        fcFooter,
        applyFilterBtn,
        toasts,
        storageMap,
        getProgressCalls: () => progressCalls,
    };
}

let harness = createHarness();

await import("../src/state/state.js");
const { loadAllFlashcardProgress } = await import("../src/storage/storage.js");
const { applySectionFilter } = await import("../src/ui/sectionFilter.js");
const {
    openFlashcards,
    maybeResumeFlashcardsSession,
} = await import("../src/flashcards/flashcards.js");

describe("section filter in quiz and flashcard modes", () => {
    beforeEach(() => {
        harness = createHarness();
        globalThis.fcQueue = [];
        globalThis.fcIndex = 0;
        globalThis.fcCorrect = 0;
        globalThis.fcWrong = 0;
        globalThis.fcAnswered = false;
        globalThis.fcSessionInitialLength = 0;
        globalThis.fcSectionIds = [];
    });

    it("applies section changes directly while flashcards mode is active", () => {
        openFlashcards();
        assert.equal(harness.flashcardView.classList.contains("active"), true);
        assert.deepEqual(globalThis.fcSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.fcQueue.length, 3);

        // Select only sec_2 and apply filter while remaining in flashcards mode
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.equal(harness.flashcardView.classList.contains("active"), true);
        assert.deepEqual(globalThis.fcSectionIds, ["sec_2"]);
        assert.deepEqual(
            globalThis.fcQueue.map((c) => c.qId),
            ["q3"],
        );
        // Quiz DOM and tree nav are updated simultaneously
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
        assert.equal(harness.treeSections[0].style.display, "none");
        assert.equal(harness.treeSections[1].style.display, "block");
        assert.equal(harness.applyFilterBtn.classList.contains("is-dirty"), false);
        assert.equal(harness.toasts.at(-1), "Filtered: 1 of 2 sections");

        // Previous session stays saved with isOpen: false, active session has isOpen: true
        const saved = loadAllFlashcardProgress();
        assert.equal(saved["sec_1|sec_2"].isOpen, false);
        assert.equal(saved["sec_2"].isOpen, true);
    });

    it("preserves progress when switching away and back between sections in flashcards mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFlashcards();
        assert.deepEqual(globalThis.fcSectionIds, ["sec_1"]);

        // Simulate progress on sec_1
        globalThis.fcIndex = 1;
        globalThis.fcCorrect = 1;

        // Switch to sec_2 inside flashcards mode
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });
        assert.deepEqual(globalThis.fcSectionIds, ["sec_2"]);
        assert.equal(globalThis.fcIndex, 0);

        // Switch back to sec_1 inside flashcards mode -> restores index & score
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        applySectionFilter({ announce: true });
        assert.deepEqual(globalThis.fcSectionIds, ["sec_1"]);
        assert.equal(globalThis.fcIndex, 1);
        assert.equal(globalThis.fcCorrect, 1);
    });

    it("merges progress when expanding sections while in flashcards mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFlashcards();
        globalThis.fcIndex = 1;
        globalThis.fcCorrect = 1;

        // Expand from [sec_1] to [sec_1, sec_2]
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.deepEqual(globalThis.fcSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.fcIndex, 1);
        assert.equal(globalThis.fcCorrect, 1);
        assert.equal(globalThis.fcQueue.length, 3);
        assert.ok(globalThis.fcQueue.some((c) => c.qId === "q3"));
    });

    it("does not disrupt the current card if the same sections are re-applied in flashcards mode", () => {
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = false;
        openFlashcards();
        const initialBody = harness.fcBody.innerHTML;
        const initialQueue = [...globalThis.fcQueue];

        applySectionFilter({ announce: true });

        assert.deepEqual(globalThis.fcQueue, initialQueue);
        assert.equal(harness.fcBody.innerHTML, initialBody);
    });

    it("falls back to all sections cleanly when applying an empty selection in flashcards mode", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        openFlashcards();
        assert.deepEqual(globalThis.fcSectionIds, ["sec_2"]);

        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = false;
        applySectionFilter({ announce: true });

        assert.equal(harness.checkboxes[0].checked, true);
        assert.equal(harness.checkboxes[1].checked, true);
        assert.deepEqual(globalThis.fcSectionIds, ["sec_1", "sec_2"]);
        assert.equal(globalThis.fcQueue.length, 3);
        assert.equal(harness.toasts[0], "Select at least one section.");
    });

    it("updates only quiz mode when applying a section filter outside flashcards mode", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        applySectionFilter({ announce: true });

        assert.equal(harness.flashcardView.classList.contains("active"), false);
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
        assert.deepEqual(globalThis.fcQueue, []);
    });

    it("syncs section filter checkboxes and quiz visibility when resuming a flashcard session", () => {
        harness.checkboxes[0].checked = false;
        harness.checkboxes[1].checked = true;
        openFlashcards();
        assert.deepEqual(globalThis.fcSectionIds, ["sec_2"]);

        // Simulate reload: checkboxes reset to all checked, flashcards closed
        harness.checkboxes[0].checked = true;
        harness.checkboxes[1].checked = true;
        harness.sections[0].style.display = "block";
        harness.sections[1].style.display = "block";
        harness.flashcardView.classList.remove("active");
        globalThis.fcQueue = [];
        globalThis.fcSectionIds = [];

        maybeResumeFlashcardsSession();

        assert.equal(harness.flashcardView.classList.contains("active"), true);
        assert.deepEqual(globalThis.fcSectionIds, ["sec_2"]);
        assert.equal(harness.checkboxes[0].checked, false);
        assert.equal(harness.checkboxes[1].checked, true);
        assert.equal(harness.sections[0].style.display, "none");
        assert.equal(harness.sections[1].style.display, "block");
    });
});
