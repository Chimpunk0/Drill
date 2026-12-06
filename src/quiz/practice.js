// ─── Shuffle helpers ─────────────────────────────────────────────────────
function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function shuffleQuestions() {
    document.querySelectorAll(".section").forEach((section) => {
        const questions = Array.from(
            section.querySelectorAll(":scope > .question"),
        );
        if (questions.length < 2) return;
        shuffleArray(questions);
        questions.forEach((q) => section.appendChild(q));
    });
    document.getElementById("tree-nav").innerHTML = "";
    generateTreeNav();
    updateQuizProgress();
}

function shuffleOptions() {
    document.querySelectorAll(".question").forEach((q) => {
        const optionsDiv = q.querySelector(".options");
        if (optionsDiv) {
            const options = Array.from(optionsDiv.querySelectorAll(".option"));
            if (options.length >= 2) {
                shuffleArray(options);
                options.forEach((opt) => optionsDiv.appendChild(opt));
            }
        }
        q.querySelectorAll("select.cloze-select").forEach((sel) => {
            const opts = Array.from(sel.options);
            if (opts.length < 3) return;
            const [placeholder, ...rest] = opts;
            shuffleArray(rest);
            sel.innerHTML = "";
            sel.appendChild(placeholder);
            rest.forEach((opt) => sel.appendChild(opt));
        });
        const chipContainer = q.querySelector(".cloze-word-bank-chips");
        if (chipContainer) {
            const chips = Array.from(chipContainer.querySelectorAll(".cloze-bank-chip"));
            if (chips.length >= 2) {
                shuffleArray(chips);
                chips.forEach((chip) => chipContainer.appendChild(chip));
            }
        }
        q.querySelectorAll(".word-order-item").forEach((item) => {
            window.resetWordOrderItem?.(item, { silent: true });
            const pool = item.querySelector("[data-order-pool]");
            if (!pool) return;
            const tiles = Array.from(pool.querySelectorAll(".word-order-tile"));
            if (tiles.length >= 2) {
                shuffleArray(tiles);
                tiles.forEach((tile) => pool.appendChild(tile));
            }
        });
    });
}

// ─── Practice mistakes mode ──────────────────────────────────────────────
function practiceWrongAnswers() {
    const ids = incorrectQuestionIds.length
        ? incorrectQuestionIds
        : loadWrongAnswerIds();
    if (ids.length === 0) {
        showToast("No wrong answers to practice. Evaluate the quiz first.");
        return;
    }
    incorrectQuestionIds = ids;
    practiceMode = true;
    document.querySelectorAll(".question").forEach((q) => {
        if (ids.includes(q.id)) {
            q.style.display = "";
            q.style.outline = "2px solid rgba(239,68,68,0.45)";
            q.style.borderRadius = "8px";
        } else {
            q.style.display = "none";
        }
    });
    document.querySelectorAll(".section").forEach((section) => {
        const visible = Array.from(
            section.querySelectorAll(".question"),
        ).some((q) => q.style.display !== "none");
        section.style.display = visible ? "block" : "none";
    });
    incorrectQuestionIds.forEach((id) => {
        const fb = document.getElementById(`${id}-fb`);
        if (fb) {
            fb.style.display = "none";
            fb.textContent = "";
        }
        const q = document.getElementById(id);
        if (!q) return;
        q.querySelectorAll('input[type="radio"]').forEach(
            (r) => (r.checked = false),
        );
        q.querySelectorAll('input[type="checkbox"]').forEach(
            (c) => (c.checked = false),
        );
        q.querySelectorAll('input[type="text"]').forEach(
            (t) => (t.value = ""),
        );
        q.querySelectorAll("select.cloze-select").forEach(
            (s) => (s.value = ""),
        );
        q.querySelectorAll(".cloze-slot").forEach((slot) => {
            window.setClozeSlotValue?.(slot, "", { silent: true });
            slot.classList.remove("is-active");
        });
        q.querySelectorAll("[data-blank-input]").forEach((control) => {
            window.clearClozeBlankVisualState?.(control);
        });
        q.querySelectorAll(".word-order-item").forEach((item) => {
            window.resetWordOrderItem?.(item, { silent: true });
        });
    });
    document.getElementById("result-container").style.display =
        "none";
    const btn = document.getElementById("practice-btn");
    window.setButtonLabel?.(btn, "End practice");
    btn.onclick = exitPracticeMode;
    window.scrollTo({ top: 0, behavior: "smooth" });
    updateQuizProgress();
}

function reviewWrongAnswers() {
    const ids = incorrectQuestionIds.length
        ? incorrectQuestionIds
        : loadWrongAnswerIds();
    if (ids.length === 0) {
        showToast("There are no saved wrong answers.");
        return;
    }
    document.querySelectorAll(".question").forEach((q) => {
        q.style.display = ids.includes(q.id) ? "" : "none";
        q.style.outline = ids.includes(q.id)
            ? "2px solid rgba(239,68,68,0.45)"
            : "";
        q.style.borderRadius = ids.includes(q.id) ? "8px" : "";
    });
    document.querySelectorAll(".section").forEach((section) => {
        const visible = Array.from(
            section.querySelectorAll(".question"),
        ).some((q) => q.style.display !== "none");
        section.style.display = visible ? "block" : "none";
    });
    document.getElementById("result-container").style.display = "none";
    window.scrollTo({ top: 0, behavior: "smooth" });
    updateQuizProgress();
}

function exitPracticeMode() {
    practiceMode = false;
    document.querySelectorAll(".question").forEach((q) => {
        q.style.display = "";
        q.style.outline = "";
        q.style.borderRadius = "";
    });
    applySectionFilter();
    const btn = document.getElementById("practice-btn");
    window.setButtonLabel?.(btn, "Practice mistakes");
    btn.onclick = practiceWrongAnswers;
    updateWrongAnswerControls();
    updateQuizProgress();
}

Object.assign(window, {
    shuffleArray,
    shuffleQuestions,
    shuffleOptions,
    practiceWrongAnswers,
    reviewWrongAnswers,
    exitPracticeMode,
});

export {
    shuffleArray,
    shuffleQuestions,
    shuffleOptions,
    practiceWrongAnswers,
    reviewWrongAnswers,
    exitPracticeMode,
};
