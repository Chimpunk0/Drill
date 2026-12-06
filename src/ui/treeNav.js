import { UI_STRINGS } from "./strings.js";
import { toggleSidebar } from "./sidebars.js";

function generateQuestionLabel(question, qIndex) {
    const questionLabel = question.querySelector(".question-label");
    if (!questionLabel) return UI_STRINGS.navigation.questionFallback(qIndex);

    const text = questionLabel.textContent.trim();
    if (!text) return UI_STRINGS.navigation.questionFallback(qIndex);
    const match = text.match(/^(\d+)\.?\s*(.+?)(?:\?|$)/);
    if (match) {
        return `${match[1]}. ${match[2].substring(0, 30)}${match[2].length > 30 ? "..." : ""}`;
    }
    const clean = text.replace(/\s+/g, " ");
    return clean.length > 34 ? `${clean.substring(0, 34)}...` : clean;
}

function generateTreeNav() {
    const treeNav = document.getElementById("tree-nav");
    const filterList = document.getElementById("filter-list");
    const sections = document.querySelectorAll(".section");

    if (treeNav) treeNav.innerHTML = "";
    if (filterList) filterList.innerHTML = "";

    sections.forEach((section, index) => {
        const sectionId = section.id;
        const titleEl = section.querySelector(".section-title");
        const sectionTitle = titleEl
            ? titleEl.textContent
            : UI_STRINGS.navigation.sectionFallback(index);

        const filterItem = document.createElement("div");
        filterItem.className = "filter-item";
        filterItem.innerHTML = `
            <input type="checkbox" id="filter-${sectionId}" value="${sectionId}" checked>
            <label for="filter-${sectionId}" title="${sectionTitle}">${sectionTitle}</label>
        `;
        filterList?.appendChild(filterItem);

        const treeSection = document.createElement("div");
        treeSection.className = "tree-section";
        treeSection.id = `tree-${sectionId}`;
        treeSection.dataset.sectionId = sectionId;

        const toggleBtn = document.createElement("button");
        toggleBtn.className = "tree-toggle";
        toggleBtn.innerHTML = `
            <span class="tree-icon">▼</span>
            <span>${sectionTitle}</span>
        `;
        toggleBtn.onclick = (e) => {
            if (!e.target.closest("a")) {
                treeSection.classList.toggle("collapsed");
            }
        };

        const questionsList = document.createElement("ul");
        questionsList.className = "tree-questions";

        section.querySelectorAll(".question").forEach((question, qIndex) => {
            const questionId = question.id;
            const li = document.createElement("li");
            li.className = "tree-question";

            const link = document.createElement("a");
            link.href = `#${questionId}`;
            link.textContent = generateQuestionLabel(question, qIndex);
            link.onclick = (e) => {
                e.preventDefault();
                if (window.innerWidth <= 768) toggleSidebar();
                document.getElementById(questionId)?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                });
                document
                    .querySelectorAll(".tree-question a")
                    .forEach((a) => a.classList.remove("active"));
                link.classList.add("active");
            };

            li.appendChild(link);
            questionsList.appendChild(li);
        });

        treeSection.appendChild(toggleBtn);
        treeSection.appendChild(questionsList);
        treeNav?.appendChild(treeSection);
    });

    syncTreeNavResults();
    window.updateFilterListOverflow?.();
}

function syncTreeNavResults() {
    document.querySelectorAll(".tree-question a").forEach((link) => {
        const questionId = (link.getAttribute("href") || "").slice(1);
        const result = document.getElementById(questionId)?.dataset.result;
        if (result === "correct" || result === "wrong") {
            link.dataset.result = result;
        } else {
            delete link.dataset.result;
        }
    });
}

function handleScroll() {
    const sections = document.querySelectorAll(".section");
    const scrollPos = window.scrollY + 100;

    sections.forEach((section) => {
        const sectionTop = section.offsetTop;
        const sectionBottom = sectionTop + section.offsetHeight;
        const sectionId = section.id;
        const treeSection = document.getElementById(`tree-${sectionId}`);

        if (scrollPos >= sectionTop && scrollPos < sectionBottom) {
            document
                .querySelectorAll(".tree-toggle")
                .forEach((t) => t.classList.remove("active"));
            const toggle = treeSection?.querySelector(".tree-toggle");
            if (toggle) toggle.classList.add("active");
        }
    });
}

Object.assign(window, { syncTreeNavResults });

export { generateTreeNav, handleScroll, syncTreeNavResults };
