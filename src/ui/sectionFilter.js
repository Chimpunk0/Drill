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
}

function applySectionFilter() {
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

    const totalSections = document.querySelectorAll(".section").length;
    const msg =
        checkedSections.length === totalSections
            ? UI_STRINGS.filter.allSections
            : UI_STRINGS.filter.filteredSections(
                  checkedSections.length,
                  totalSections,
              );
    console.log(msg);

    if (checkedSections.length === 0) {
        alert(UI_STRINGS.filter.emptySelection);
        selectAllSections(true);
        applySectionFilter();
    }

    if (window.innerWidth <= 768) {
        document
            .querySelector(".filter-section")
            ?.classList.add("collapsed");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

export {
    toggleFilter,
    toggleQuizSetSelector,
    selectAllSections,
    applySectionFilter,
};
