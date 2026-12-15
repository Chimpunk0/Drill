import { UI_STRINGS } from "./strings.js";

function toggleFilter() {
    document
        .querySelector(".filter-section")
        ?.classList.toggle("collapsed");
    document.getElementById("filter-icon")?.classList.toggle("collapsed");
}

function toggleQuizSetSelector() {
    document
        .querySelector(".quiz-set-selector")
        ?.classList.toggle("collapsed");
    document.getElementById("quiz-set-icon")?.classList.toggle("collapsed");
}

function selectAllSections(select) {
    document
        .querySelectorAll('#filter-list input[type="checkbox"]')
        .forEach((cb) => {
            cb.checked = select;
        });
    setFilterDirty(true);
}

// The Apply button stays quiet until the selection actually changes.
function setFilterDirty(dirty) {
    document
        .getElementById("apply-filter-btn")
        ?.classList.toggle("is-dirty", dirty);
}

function updateFilterListOverflow() {
    const list = document.getElementById("filter-list");
    if (!list) return;
    const hasMore =
        list.scrollHeight > list.clientHeight + 1 &&
        list.scrollTop + list.clientHeight < list.scrollHeight - 1;
    list.classList.toggle("has-more", hasMore);
}

function initFilterListOverflow() {
    const list = document.getElementById("filter-list");
    if (!list) return;
    list.addEventListener("scroll", updateFilterListOverflow);
    list.addEventListener("change", () => setFilterDirty(true));
    window.addEventListener("resize", updateFilterListOverflow);
    updateFilterListOverflow();
}

function syncSectionFilterDom(sectionIds) {
    const selectedSet = new Set(sectionIds);
    document.querySelectorAll(".section").forEach((section) => {
        section.style.display = selectedSet.has(section.id)
            ? "block"
            : "none";
    });

    document.querySelectorAll(".tree-section").forEach((treeSec) => {
        const secId = treeSec.dataset.sectionId;
        treeSec.style.display = selectedSet.has(secId) ? "block" : "none";
    });
}

function syncSectionFilterSelection(sectionIds) {
    const selectedSet = new Set(sectionIds || []);
    const checkboxes = Array.from(
        document.querySelectorAll('#filter-list input[type="checkbox"]'),
    );
    if (checkboxes.length === 0) return;
    const hasMatch = checkboxes.some((cb) => selectedSet.has(cb.value));
    if (!hasMatch) return;

    checkboxes.forEach((cb) => {
        cb.checked = selectedSet.has(cb.value);
    });
    syncSectionFilterDom(
        checkboxes.filter((cb) => cb.checked).map((cb) => cb.value),
    );
    setFilterDirty(false);
    window.updateQuizProgress?.();
}

function applySectionFilter({ announce = false } = {}) {
    const checkboxes = Array.from(
        document.querySelectorAll('#filter-list input[type="checkbox"]'),
    );
    const checkedSections = checkboxes
        .filter((cb) => cb.checked)
        .map((cb) => cb.value);

    if (checkedSections.length === 0) {
        if (checkboxes.length === 0) return;
        showToast(UI_STRINGS.filter.emptySelection);
        selectAllSections(true);
        applySectionFilter({ announce: false });
        return;
    }

    syncSectionFilterDom(checkedSections);
    setFilterDirty(false);

    const totalSections = document.querySelectorAll(".section").length;
    const msg =
        checkedSections.length === totalSections
            ? UI_STRINGS.filter.allSections
            : UI_STRINGS.filter.filteredSections(
                  checkedSections.length,
                  totalSections,
              );
    if (announce) showToast(msg);

    if (window.innerWidth <= 768) {
        document
            .querySelector(".filter-section")
            ?.classList.add("collapsed");
    }

    window.applyFocusSectionFilter?.(checkedSections);
    window.applySrsSectionFilter?.(checkedSections);
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.updateQuizProgress?.();
}

if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initFilterListOverflow);
}

if (typeof window !== "undefined") {
    Object.assign(window, {
        updateFilterListOverflow,
        syncSectionFilterSelection,
    });
}

export {
    toggleFilter,
    toggleQuizSetSelector,
    selectAllSections,
    syncSectionFilterDom,
    syncSectionFilterSelection,
    applySectionFilter,
    updateFilterListOverflow,
};
