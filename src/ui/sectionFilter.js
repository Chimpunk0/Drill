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

function applySectionFilter({ announce = false } = {}) {
    const checkedSections = Array.from(
        document.querySelectorAll(
            '#filter-list input[type="checkbox"]:checked',
        ),
    ).map((cb) => cb.value);

    document.querySelectorAll(".section").forEach((section) => {
        section.style.display = checkedSections.includes(section.id)
            ? "block"
            : "none";
    });

    document.querySelectorAll(".tree-section").forEach((treeSec) => {
        const secId = treeSec.dataset.sectionId;
        treeSec.style.display = checkedSections.includes(secId)
            ? "block"
            : "none";
    });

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

    if (checkedSections.length === 0) {
        showToast(UI_STRINGS.filter.emptySelection);
        selectAllSections(true);
        applySectionFilter();
    }

    if (window.innerWidth <= 768) {
        document
            .querySelector(".filter-section")
            ?.classList.add("collapsed");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
    window.updateQuizProgress?.();
}

document.addEventListener("DOMContentLoaded", initFilterListOverflow);

Object.assign(window, { updateFilterListOverflow });

export {
    toggleFilter,
    toggleQuizSetSelector,
    selectAllSections,
    applySectionFilter,
    updateFilterListOverflow,
};
