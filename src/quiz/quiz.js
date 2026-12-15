// Evaluation Functions
function buildFeedbackHTML(
    qId,
    statusText,
    cssClass,
    explanation,
    correctAnswerText,
    extraText = null,
) {
    let html = `<div class="feedback ${cssClass} feedback-visible">`;
    html += `<span>${statusText}</span>`;
    if (extraText) {
        html += `<div class="feedback-partial">${escapeHtml(extraText)}</div>`;
    }
    if (correctAnswerText) {
        html += `<div class="feedback-correct-answer">Correct answer: <strong>${escapeHtml(correctAnswerText)}</strong></div>`;
    }
    if (explanation) {
        html += `<div class="feedback-explanation">${renderExplanationHTML(explanation)}</div>`;
    }
    html += `</div>`;
    return html;
}

function getGradeTier(percent) {
    if (percent >= 90) return { message: "Excellent!", tier: "great" };
    if (percent >= 70) return { message: "Good!", tier: "good" };
    if (percent >= 50) return { message: "Needs practice", tier: "ok" };
    return { message: "Keep practicing!", tier: "low" };
}

// A teacher's pen circle around the score. The path deliberately overshoots
// its start so it reads as drawn by hand.
function renderGradeCircle(percent) {
    return `
        <div class="result-grade">
            <svg class="result-circle" viewBox="0 0 140 124" aria-hidden="true">
                <path pathLength="1" d="M78 10C110 9 134 30 132 60c-2 32-30 55-66 54C32 113 8 92 9 62 10 32 36 12 72 11c14 0 26 3 35 9" />
            </svg>
            <span class="result-percent"><span class="result-percent-value">${percent}</span><small>%</small></span>
        </div>`;
}

function countUpPercent(el, target) {
    if (!el) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || target <= 0) {
        el.textContent = String(target);
        return;
    }
    const start = performance.now();
    const duration = 900;
    const step = (now) => {
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = String(Math.round(target * eased));
        if (t < 1) requestAnimationFrame(step);
    };
    el.textContent = "0";
    requestAnimationFrame(step);
}

function renderExplanationHTML(explanation) {
    if (explanation && typeof explanation === "object" && typeof explanation.html === "string") {
        return explanation.html;
    }
    return escapeHtml(explanation);
}

function normalizeClozeAnswer(value, matchMode = "flexible") {
    let text = String(value || "")
        .trim()
        .replace(/[\u2018\u2019\u2032]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, "-")
        .replace(/\s+/g, " ")
        .toLowerCase();
    if (matchMode !== "strict") {
        text = text.replace(/\s+([,.;:?!])/g, "$1").replace(/[?!.]+$/g, "").trim();
    }
    return text;
}

function parseClozeAnswers(raw) {
    if (Array.isArray(raw)) {
        return raw.map((item) => String(item).trim()).filter(Boolean);
    }
    try {
        const parsed = JSON.parse(String(raw || "[]"));
        if (Array.isArray(parsed)) {
            return parsed.map((item) => String(item).trim()).filter(Boolean);
        }
    } catch (e) {}
    return [];
}

function evaluateClozeBlankAnswer(userVal, acceptedAnswers, matchMode = "flexible") {
    const trimmed = String(userVal || "").trim();
    if (!trimmed) {
        return { answered: false, isCorrect: false };
    }
    const answers = parseClozeAnswers(acceptedAnswers);
    const normalizedUser = normalizeClozeAnswer(trimmed, matchMode);
    const isCorrect = answers.some(
        (ans) => normalizeClozeAnswer(ans, matchMode) === normalizedUser,
    );
    return { answered: true, isCorrect };
}

function evaluateWordOrderAnswer(actualTokens, expectedTokens) {
    const actual = Array.isArray(actualTokens) ? actualTokens.map(String) : [];
    const expected = Array.isArray(expectedTokens) ? expectedTokens.map(String) : [];
    if (actual.length === 0) {
        return {
            answered: false,
            isCorrect: false,
            tileResults: [],
        };
    }
    const tileResults = actual.map((token, idx) => {
        if (idx >= expected.length) return false;
        return (
            normalizeClozeAnswer(token, "strict") ===
            normalizeClozeAnswer(expected[idx], "strict")
        );
    });
    const isCorrect =
        actual.length === expected.length &&
        expected.length > 0 &&
        tileResults.every(Boolean);
    return {
        answered: true,
        isCorrect,
        tileResults,
    };
}

function formatWordOrderSentence(tokens) {
    return (tokens || [])
        .join(" ")
        .replace(/\s+([?!.,;:])/g, "$1");
}

function getClozeControlValue(control) {
    if (!control) return "";
    if (control.dataset.blankInput === "bank") {
        return (control.dataset.value || "").trim();
    }
    return (control.value || "").trim();
}

function evaluateClozeContainer(containerEl) {
    const controls = Array.from(
        containerEl.querySelectorAll("[data-blank-input]"),
    );
    let score = 0;
    let answered = 0;
    const total = controls.length;

    controls.forEach((control) => {
        const wrap = control.closest(".cloze-blank-wrap");
        const answers = parseClozeAnswers(control.dataset.answers);
        const matchMode = control.dataset.matchMode || "flexible";
        const userVal = getClozeControlValue(control);
        const result = evaluateClozeBlankAnswer(userVal, answers, matchMode);

        if (result.answered) answered++;
        if (result.isCorrect) score++;

        if (wrap) {
            wrap.classList.remove("is-correct", "is-wrong", "is-unanswered");
            control.classList.remove("correct", "wrong");
            const badge = wrap.querySelector(".cloze-blank-badge");
            const correction = wrap.querySelector(".cloze-blank-correction");
            if (result.isCorrect) {
                wrap.classList.add("is-correct");
                control.classList.add("correct");
                if (badge) badge.textContent = "✓";
                if (correction) {
                    correction.hidden = true;
                    correction.textContent = "";
                }
            } else {
                wrap.classList.add(result.answered ? "is-wrong" : "is-unanswered");
                control.classList.add("wrong");
                if (badge) badge.textContent = "✗";
                if (correction) {
                    correction.hidden = false;
                    correction.textContent = answers[0] || "";
                }
            }
        }
    });

    return {
        score,
        total,
        answered,
        isFullyCorrect: total > 0 && score === total,
        isUnanswered: answered === 0,
    };
}

function evaluateWordOrderContainer(containerEl) {
    const items = Array.from(containerEl.querySelectorAll(".word-order-item"));
    let score = 0;
    let answered = 0;
    const total = items.length;

    items.forEach((itemEl) => {
        let expected = [];
        try {
            expected = JSON.parse(itemEl.dataset.expected || "[]");
        } catch (e) {}
        const tray = itemEl.querySelector("[data-order-tray]");
        const trayTiles = tray
            ? Array.from(tray.querySelectorAll(".word-order-tile"))
            : [];
        const actual = trayTiles.map((tile) => tile.dataset.token || "");
        const result = evaluateWordOrderAnswer(actual, expected);

        if (result.answered) answered++;
        if (result.isCorrect) score++;

        itemEl.classList.remove("is-correct", "is-wrong", "is-unanswered");
        itemEl.querySelectorAll(".word-order-tile").forEach((tile) => {
            tile.classList.remove("tile-correct", "tile-wrong");
        });
        trayTiles.forEach((tile, idx) => {
            tile.classList.add(result.tileResults[idx] ? "tile-correct" : "tile-wrong");
        });

        const fb = itemEl.querySelector(".word-order-item-feedback");
        if (result.isCorrect) {
            itemEl.classList.add("is-correct");
            if (fb) {
                fb.hidden = true;
                fb.innerHTML = "";
            }
        } else {
            itemEl.classList.add(result.answered ? "is-wrong" : "is-unanswered");
            if (fb) {
                fb.hidden = false;
                fb.innerHTML = `<span class="word-order-correct-label">Correct order:</span> <strong>${escapeHtml(formatWordOrderSentence(expected))}</strong>`;
            }
        }
    });

    return {
        score,
        total,
        answered,
        isFullyCorrect: total > 0 && score === total,
        isUnanswered: answered === 0,
    };
}

function evaluateQuiz() {
    let score = 0;
    let total = 0;
    let answered = 0;
    incorrectQuestionIds = [];

    const visibleSections = document.querySelectorAll(
        '.section:not([style*="display: none"])',
    );
    visibleSections.forEach((sec) => {
        const questions = practiceMode
            ? sec.querySelectorAll(".question")
            : sec.querySelectorAll(
                  ".question:not([style*='display: none'])",
              );
        questions.forEach((q) => {
            const qId = q.id;
            const feedbackEl = document.getElementById(`${qId}-fb`);
            const correctVal = q.getAttribute("data-answer");
            const keywords = q.getAttribute("data-keywords");
            const answerMode = q.getAttribute("data-answer-mode");
            const explanation = getExplanation(
                qId,
                getAutoExplanationFromQuestionEl(q),
            );
            if (!feedbackEl) return;

            if (q.dataset.questionType === "cloze") {
                const res = evaluateClozeContainer(q);
                total += res.total;
                score += res.score;
                answered += res.answered;
                if (res.isFullyCorrect) {
                    q.dataset.result = "correct";
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        `Correct! (${res.score}/${res.total})`,
                        "correct",
                        explanation,
                        null,
                    );
                } else {
                    q.dataset.result = res.isUnanswered ? "unanswered" : "wrong";
                    incorrectQuestionIds.push(qId);
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        res.isUnanswered
                            ? `Unanswered (0/${res.total}).`
                            : `${res.score} / ${res.total} correct.`,
                        "incorrect",
                        explanation,
                        null,
                        res.isUnanswered
                            ? null
                            : "Check the highlighted gaps above for the expected answers.",
                    );
                }
                return;
            }

            if (q.dataset.questionType === "word_order") {
                const res = evaluateWordOrderContainer(q);
                total += res.total;
                score += res.score;
                answered += res.answered;
                if (res.isFullyCorrect) {
                    q.dataset.result = "correct";
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        `Correct! (${res.score}/${res.total})`,
                        "correct",
                        explanation,
                        null,
                    );
                } else {
                    q.dataset.result = res.isUnanswered ? "unanswered" : "wrong";
                    incorrectQuestionIds.push(qId);
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        res.isUnanswered
                            ? `Unanswered (0/${res.total}).`
                            : `${res.score} / ${res.total} sentences correct.`,
                        "incorrect",
                        explanation,
                        null,
                        res.isUnanswered
                            ? null
                            : "See the correct word order shown under each highlighted sentence.",
                    );
                }
                return;
            }

            total++;

            if (q.querySelector('input[type="radio"]')) {
                const selected = document.querySelector(
                    `input[name="${qId}"]:checked`,
                );
                const correctText = getOptionText(q, correctVal);
                if (!selected) {
                    q.dataset.result = "unanswered";
                    incorrectQuestionIds.push(qId);
                    setQuestionSingleOptionStates(q, null, correctVal);
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Unanswered.",
                            "incorrect",
                            explanation,
                            correctText,
                        );
                } else if (selected.value === correctVal) {
                    q.dataset.result = "correct";
                    score++;
                    answered++;
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        "Correct!",
                        "correct",
                        explanation,
                        null,
                    );
                    setQuestionSingleOptionStates(q, selected.value, correctVal);
                } else {
                    q.dataset.result = "wrong";
                    answered++;
                    incorrectQuestionIds.push(qId);
                    setQuestionSingleOptionStates(q, selected.value, correctVal);
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        "Incorrect.",
                        "incorrect",
                        explanation,
                        correctText,
                    );
                }
            } else if (q.querySelector('input[type="checkbox"]')) {
                const selected = Array.from(
                    q.querySelectorAll(`input[type="checkbox"][name="${qId}"]:checked`),
                ).map((cb) => cb.value);
                const correctValues = parseMultiAnswerValues(correctVal);
                const correctText = getOptionTextList(q, correctValues);
                const partialText = getPartialMultiAnswerText(
                    selected,
                    correctValues,
                );
                setQuestionMultiOptionStates(q, selected, correctValues);
                const isCorrect =
                    selected.length === correctValues.length &&
                    selected.every((value) => correctValues.includes(value));
                if (selected.length === 0) {
                    q.dataset.result = "unanswered";
                    incorrectQuestionIds.push(qId);
                    feedbackEl.outerHTML = buildFeedbackHTML(
                        qId,
                        "Unanswered.",
                        "incorrect",
                        explanation,
                        correctText,
                    );
                } else {
                    answered++;
                    if (isCorrect) {
                        q.dataset.result = "correct";
                        score++;
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Correct!",
                            "correct",
                            explanation,
                            null,
                        );
                    } else {
                        q.dataset.result = "wrong";
                        incorrectQuestionIds.push(qId);
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Incorrect.",
                            "incorrect",
                            explanation,
                            correctText,
                            partialText,
                        );
                    }
                }
            } else if (q.querySelector('input[type="text"]')) {
                const input = document.getElementById(
                    `${qId}-input`,
                );
                const userVal = input
                    ? input.value.trim().toLowerCase()
                    : "";
                // Build accepted answers list for display
                const acceptedAnswers = keywords
                    ? parseTextKeywords(keywords)
                    : correctVal !== "text"
                      ? [correctVal]
                      : [];

                if (!userVal) {
                    q.dataset.result = "unanswered";
                    incorrectQuestionIds.push(qId);
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Unanswered.",
                            "incorrect",
                            explanation,
                            acceptedAnswers.length
                                ? acceptedAnswers[0]
                                : null,
                        );
                } else {
                    let isCorrect = false;
                    let partialText = null;
                    if (keywords) {
                        const evaluation = evaluateTextKeywordAnswer(
                            userVal,
                            keywords,
                            answerMode,
                        );
                        isCorrect = evaluation.isCorrect;
                        partialText = getPartialTextKeywordAnswerText(
                            evaluation.matchedCount,
                            evaluation.totalCount,
                        );
                    } else if (correctVal !== "text") {
                        isCorrect =
                            userVal === correctVal.toLowerCase();
                    }
                    answered++;
                    if (isCorrect) {
                        q.dataset.result = "correct";
                        score++;
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Correct!",
                            "correct",
                            explanation,
                            null,
                        );
                    } else {
                        q.dataset.result = "wrong";
                        incorrectQuestionIds.push(qId);
                        feedbackEl.outerHTML = buildFeedbackHTML(
                            qId,
                            "Incorrect.",
                            "incorrect",
                            explanation,
                            acceptedAnswers.length
                                ? acceptedAnswers.join(" / ")
                                : null,
                            partialText,
                            partialText,
                        );
                    }
                }
            }
        });
    });

    const resContainer =
        document.getElementById("result-container");
    const resText = document.getElementById("result-text");
    const progressFill = document.getElementById("progress-fill");
    const progressFillWrong = document.getElementById("progress-fill-wrong");
    const resultLegend = document.getElementById("result-legend");
    const resultSubline = document.getElementById("result-subline");

    if (total === 0) {
        delete resContainer.dataset.tier;
        resText.innerHTML = `No questions to evaluate.`;
        progressFill.style.width = "0%";
        progressFillWrong.style.width = "0%";
        resultLegend.textContent = "";
        resultSubline.textContent = "";
    } else {
        const percent = Math.round((score / total) * 100);
        const { message, tier } = getGradeTier(percent);

        const wrongCount = answered - score;
        const unansweredCount = total - answered;
        resContainer.dataset.tier = tier;
        resText.innerHTML = `
            ${renderGradeCircle(percent)}
            <div class="result-body">
                <div class="result-message">${message}</div>
                <div class="result-score">Score <strong>${score} / ${total}</strong></div>
            </div>
        `;
        countUpPercent(resText.querySelector(".result-percent-value"), percent);
        progressFill.style.width = `${(score / total) * 100}%`;
        progressFillWrong.style.width = `${(wrongCount / total) * 100}%`;
        resultLegend.textContent =
            `${score} correct · ${wrongCount} wrong · ${unansweredCount} unanswered`;
        resultSubline.textContent =
            answered < total && answered > 0
                ? `Of the ${answered} you answered, ${score} correct (${Math.round((score / answered) * 100)}%)`
                : "";
    }
    saveWrongAnswerIds(incorrectQuestionIds);
    resContainer.style.display = "block";
    resContainer.classList.remove("is-revealed");
    void resContainer.offsetWidth;
    resContainer.classList.add("is-revealed");
    resContainer.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
    });
    nextMistakeCursor = -1;
    updateNextMistakeButton();
    updateQuizProgress();
    window.syncTreeNavResults?.();
}

let nextMistakeCursor = -1;

function updateNextMistakeButton() {
    const btn = document.getElementById("next-mistake-btn");
    if (!btn) return;
    const isVisible = (q) =>
        q.style.display !== "none" &&
        q.closest(".section")?.style.display !== "none";
    const wrongCount = Array.from(
        document.querySelectorAll('.question[data-result="wrong"]'),
    ).filter(isVisible).length;
    const count =
        wrongCount ||
        Array.from(
            document.querySelectorAll('.question[data-result="unanswered"]'),
        ).filter(isVisible).length;
    btn.hidden = count === 0;
    window.setButtonLabel?.(btn, `Next mistake (${count}) ↓`);
}

function goToNextMistake() {
    const isVisible = (q) =>
        q.style.display !== "none" &&
        q.closest(".section")?.style.display !== "none";
    let pool = Array.from(
        document.querySelectorAll('.question[data-result="wrong"]'),
    ).filter(isVisible);
    if (pool.length === 0) {
        pool = Array.from(
            document.querySelectorAll('.question[data-result="unanswered"]'),
        ).filter(isVisible);
    }
    if (pool.length === 0) return;
    nextMistakeCursor = (nextMistakeCursor + 1) % pool.length;
    const q = pool[nextMistakeCursor];
    q.scrollIntoView({ block: "start" });
    q.querySelector("input, select, .cloze-slot, .word-order-tile")?.focus({
        preventScroll: true,
    });
}

let lastAnsweredCount = null;

function updateQuizProgress() {
    const label = document.getElementById("quiz-dock-label");
    const fill = document.getElementById("quiz-dock-fill");
    if (!label) return;
    let total = 0;
    let answered = 0;
    document.querySelectorAll(".section").forEach((sec) => {
        if (sec.style.display === "none") return;
        const totalBefore = total;
        const answeredBefore = answered;
        sec.querySelectorAll(".question").forEach((q) => {
            if (q.style.display === "none") return;
            if (q.dataset.questionType === "cloze") {
                const controls = q.querySelectorAll("[data-blank-input]");
                total += controls.length;
                controls.forEach((control) => {
                    if (getClozeControlValue(control)) answered++;
                });
                return;
            }
            if (q.dataset.questionType === "word_order") {
                const items = q.querySelectorAll(".word-order-item");
                total += items.length;
                items.forEach((item) => {
                    const tray = item.querySelector("[data-order-tray]");
                    if (tray?.querySelector(".word-order-tile")) answered++;
                });
                return;
            }
            total++;
            if (
                q.querySelector('input[type="radio"]:checked') ||
                q.querySelector('input[type="checkbox"]:checked')
            ) {
                answered++;
            } else {
                const text = q.querySelector('input[type="text"]');
                if (text && text.value.trim()) answered++;
            }
        });
        const sectionTotal = total - totalBefore;
        const sectionDone =
            sectionTotal > 0 && answered - answeredBefore === sectionTotal;
        sec.classList.toggle("is-complete", sectionDone);
        document
            .querySelector(`#filter-list input[value="${CSS.escape(sec.id)}"]`)
            ?.closest(".filter-item")
            ?.classList.toggle("is-complete", sectionDone);
    });
    label.textContent = `${answered} / ${total} answered`;
    if (fill) {
        fill.style.width = total ? `${(answered / total) * 100}%` : "0%";
        // A quick pencil scribble each time another answer lands.
        if (lastAnsweredCount !== null && answered > lastAnsweredCount) {
            fill.classList.remove("is-scribbling");
            void fill.offsetWidth;
            fill.classList.add("is-scribbling");
        }
    }
    lastAnsweredCount = answered;
}

function clearQuiz() {
    const mount = document.getElementById("quiz-sections-mount");
    const root = mount || document;
    root.querySelectorAll('input[type="radio"]').forEach((r) => (r.checked = false));
    root.querySelectorAll('input[type="checkbox"]').forEach((c) => (c.checked = false));
    root.querySelectorAll('input[type="text"]').forEach((i) => (i.value = ""));
    root.querySelectorAll("select.cloze-select").forEach((s) => (s.value = ""));
    root.querySelectorAll(".cloze-slot").forEach((slot) => {
        window.setClozeSlotValue?.(slot, "", { silent: true });
        slot.classList.remove("is-active");
    });
    root.querySelectorAll("[data-blank-input]").forEach((control) => {
        window.clearClozeBlankVisualState?.(control);
    });
    root.querySelectorAll(".word-order-item").forEach((item) => {
        window.resetWordOrderItem?.(item, { silent: true });
    });
    root.querySelectorAll(".option").forEach((el) =>
        el.classList.remove("partial-correct", "correct", "wrong"),
    );
    document
        .querySelectorAll(".fo-option")
        .forEach((el) =>
            el.classList.remove("partial-correct", "correct", "wrong"),
        );
    // Restore feedback divs (they may have been replaced by outerHTML)
    document.querySelectorAll(".question").forEach((q) => {
        const existing = document.getElementById(`${q.id}-fb`);
        if (!existing) {
            const fb = document.createElement("div");
            fb.className = "feedback";
            fb.id = `${q.id}-fb`;
            q.appendChild(fb);
        } else {
            existing.style.display = "none";
            existing.innerHTML = "";
        }
    });
    document.querySelectorAll(".feedback").forEach((fb) => {
        fb.style.display = "none";
        fb.innerHTML = "";
    });
    document.getElementById("result-container").style.display =
        "none";
    document.getElementById("progress-fill").style.width = "0%";
    const progressFillWrong = document.getElementById("progress-fill-wrong");
    if (progressFillWrong) progressFillWrong.style.width = "0%";
    document
        .querySelectorAll(".question[data-result]")
        .forEach((q) => delete q.dataset.result);
    nextMistakeCursor = -1;
    updateNextMistakeButton();
    incorrectQuestionIds = [];
    updateWrongAnswerControls();
    clearStorage();
    updateQuizProgress();
    window.syncTreeNavResults?.();
}

function getOptionText(questionEl, val) {
    const input = questionEl.querySelector(`input[value="${val}"]`);
    if (input && input.nextElementSibling) {
        const text = input.nextElementSibling.textContent;
        return text.length > 100
            ? text.substring(0, 100) + "..."
            : text;
    }
    return val;
}

function parseMultiAnswerValues(answer) {
    return answer
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
}

function getOptionTextList(questionEl, values) {
    return values.map((val) => getOptionText(questionEl, val)).join(" / ");
}

function getPartialMultiAnswerText(selectedValues, correctValues) {
    const matchedCount = selectedValues.filter((value) =>
        correctValues.includes(value),
    ).length;
    if (matchedCount <= 0 || matchedCount >= correctValues.length) {
        return null;
    }
    return `Correct options selected: ${matchedCount}/${correctValues.length}`;
}

function parseTextKeywords(keywords) {
    if (Array.isArray(keywords)) {
        return keywords
            .map((keyword) => String(keyword).trim())
            .filter(Boolean);
    }
    const rawKeywords = String(keywords || "").trim();
    if (rawKeywords.startsWith("[")) {
        try {
            const parsed = JSON.parse(rawKeywords);
            if (Array.isArray(parsed)) return parseTextKeywords(parsed);
        } catch (e) {}
    }
    return rawKeywords
        .split(",")
        .map((keyword) => keyword.trim().toLowerCase())
        .filter(Boolean);
}

function normalizeTextAnswer(value) {
    return String(value || "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

function tokenizeTextAnswer(value) {
    return normalizeTextAnswer(value).split(" ").filter(Boolean);
}

function getSequenceKeywords(keywordList) {
    if (!keywordList.length) return [];
    const sequenceKeywords =
        keywordList.length % 2 === 0 &&
        keywordList
            .slice(0, keywordList.length / 2)
            .every((keyword, index) => keyword === keywordList[index + keywordList.length / 2])
            ? keywordList.slice(0, keywordList.length / 2)
            : keywordList;
    const joined = sequenceKeywords.join(" ");
    return tokenizeTextAnswer(joined);
}

function inferTextAnswerMode(keywordList, answerMode) {
    if (answerMode) return answerMode;
    const sequence = getSequenceKeywords(keywordList);
    if (
        sequence.length > 1 &&
        sequence.every((token) => /^\d+$/.test(token))
    ) {
        return "sequence";
    }
    return "contains_any";
}

function countMatchedKeywords(normalizedUser, normalizedKeywords) {
    return normalizedKeywords.filter((keyword) =>
        normalizedUser.includes(keyword),
    ).length;
}

function evaluateTextKeywordAnswer(userVal, keywords, answerMode = null) {
    const keywordList = parseTextKeywords(keywords);
    const normalizedUser = normalizeTextAnswer(userVal);
    const mode = inferTextAnswerMode(keywordList, answerMode);
    if (mode === "sequence") {
        const expected = getSequenceKeywords(keywordList);
        const actual = tokenizeTextAnswer(userVal);
        const matchedCount = expected.filter(
            (token, index) => token === actual[index],
        ).length;
        return {
            isCorrect:
                expected.length > 0 &&
                actual.length === expected.length &&
                matchedCount === expected.length,
            matchedCount,
            totalCount: expected.length,
            mode,
        };
    }

    const normalizedKeywords = keywordList
        .map((keyword) => normalizeTextAnswer(keyword))
        .filter(Boolean);
    const matchedCount = countMatchedKeywords(
        normalizedUser,
        [...new Set(normalizedKeywords)],
    );
    const totalCount =
        mode === "contains_all"
            ? new Set(normalizedKeywords).size
            : normalizedKeywords.length;
    return {
        isCorrect:
            normalizedKeywords.length > 0 &&
            (mode === "contains_all"
                ? matchedCount === totalCount
                : matchedCount > 0),
        matchedCount,
        totalCount,
        mode,
    };
}

function getPartialTextKeywordAnswerText(matchedCount, totalCount) {
    if (
        totalCount <= 1 ||
        matchedCount <= 0 ||
        matchedCount >= totalCount
    ) {
        return null;
    }
    return `Correct answer parts entered: ${matchedCount}/${totalCount}`;
}

function setQuestionSingleOptionStates(questionEl, selectedValue, correctValue) {
    if (!questionEl) return;
    questionEl.querySelectorAll(".option").forEach((optionEl) => {
        optionEl.classList.remove("partial-correct", "correct", "wrong");
        const input = optionEl.querySelector('input[type="radio"]');
        if (!input) return;
        const isCorrect = input.value === correctValue;
        const isSelected = input.value === selectedValue;
        if (isCorrect && isSelected) {
            optionEl.classList.add("correct");
        } else if (isCorrect) {
            optionEl.classList.add("partial-correct");
        } else if (isSelected) {
            optionEl.classList.add("wrong");
        }
    });
}

function setQuestionMultiOptionStates(questionEl, selectedValues, correctValues) {
    if (!questionEl) return;
    questionEl.querySelectorAll(".option").forEach((optionEl) => {
        optionEl.classList.remove("partial-correct", "correct", "wrong");
        const input = optionEl.querySelector(
            'input[type="radio"], input[type="checkbox"]',
        );
        if (!input) return;
        const value = input.value;
        const isCorrect = correctValues.includes(value);
        const isSelected = selectedValues.includes(value);
        if (isCorrect && !isSelected) {
            optionEl.classList.add("partial-correct");
        } else if (isCorrect && isSelected) {
            optionEl.classList.add("correct");
        } else if (isSelected && !isCorrect) {
            optionEl.classList.add("wrong");
        }
    });
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getAutoExplanationFromQuestionEl(questionEl) {
    if (!questionEl) return null;
    if (
        questionEl.dataset.questionType === "cloze" ||
        questionEl.dataset.questionType === "word_order"
    ) {
        return null;
    }
    const correctVal = questionEl.getAttribute("data-answer") || "";
    const keywords = questionEl.getAttribute("data-keywords") || "";
    if (questionEl.querySelector('input[type="radio"]')) {
        const correctText = getOptionText(questionEl, correctVal);
        return `The correct answer is ${correctText}.`;
    }
    if (questionEl.querySelector('input[type="checkbox"]')) {
        const parts = parseMultiAnswerValues(correctVal);
        const correctText = getOptionTextList(questionEl, parts);
        return `The correct answers are ${correctText}.`;
    }
    if (keywords) {
        const accepted = parseTextKeywords(keywords);
        if (accepted.length > 0) {
            return `Accepted answer: ${accepted.join(" / ")}.`;
        }
    }
    if (correctVal && correctVal !== "text") {
        return `The correct answer is ${correctVal}.`;
    }
    return null;
}

function getAutoExplanationFromFcQuestion(q) {
    if (!q) return null;
    const correctVal = q.correctVal || "";
    if (q.kind === "radio") {
        const match = q.options.find((o) => o.value === correctVal);
        if (match) {
            const tmp = document.createElement("div");
            tmp.innerHTML = match.html;
            return `The correct answer is ${tmp.textContent.trim()}.`;
        }
    } else if (q.kind === "checkbox") {
        const values = parseMultiAnswerValues(correctVal);
        const tmp = document.createElement("div");
        const texts = q.options
            .filter((o) => values.includes(o.value))
            .map((o) => {
                tmp.innerHTML = o.html;
                return tmp.textContent.trim();
            });
        if (texts.length > 0) {
            return `The correct answers are ${texts.join(" / ")}.`;
        }
    }
    if (q.keywords) {
        const accepted = parseTextKeywords(q.keywords);
        if (accepted.length > 0) {
            return `Accepted answer: ${accepted.join(" / ")}.`;
        }
    }
    if (correctVal && correctVal !== "text") {
        return `The correct answer is ${correctVal}.`;
    }
    return null;
}

function getExplanation(qId, fallback) {
    return EXPLANATIONS[qId] || fallback || null;
}

const quizApi = {
    buildFeedbackHTML,
    evaluateQuiz,
    clearQuiz,
    goToNextMistake,
    updateNextMistakeButton,
    updateQuizProgress,
    getOptionText,
    parseMultiAnswerValues,
    getOptionTextList,
    getPartialMultiAnswerText,
    parseTextKeywords,
    normalizeTextAnswer,
    evaluateTextKeywordAnswer,
    getPartialTextKeywordAnswerText,
    normalizeClozeAnswer,
    parseClozeAnswers,
    evaluateClozeBlankAnswer,
    evaluateWordOrderAnswer,
    formatWordOrderSentence,
    getClozeControlValue,
    evaluateClozeContainer,
    evaluateWordOrderContainer,
    setQuestionMultiOptionStates,
    renderExplanationHTML,
    getGradeTier,
    renderGradeCircle,
    countUpPercent,
    escapeHtml,
    getAutoExplanationFromQuestionEl,
    getAutoExplanationFromFcQuestion,
    getExplanation,
};

if (typeof window !== "undefined") {
    Object.assign(window, quizApi);
}

export {
    buildFeedbackHTML,
    evaluateQuiz,
    clearQuiz,
    goToNextMistake,
    updateNextMistakeButton,
    updateQuizProgress,
    getOptionText,
    parseMultiAnswerValues,
    getOptionTextList,
    getPartialMultiAnswerText,
    parseTextKeywords,
    normalizeTextAnswer,
    tokenizeTextAnswer,
    getSequenceKeywords,
    inferTextAnswerMode,
    evaluateTextKeywordAnswer,
    getPartialTextKeywordAnswerText,
    normalizeClozeAnswer,
    parseClozeAnswers,
    evaluateClozeBlankAnswer,
    evaluateWordOrderAnswer,
    formatWordOrderSentence,
    getClozeControlValue,
    evaluateClozeContainer,
    evaluateWordOrderContainer,
    setQuestionMultiOptionStates,
    renderExplanationHTML,
    getGradeTier,
    renderGradeCircle,
    countUpPercent,
    escapeHtml,
    getAutoExplanationFromQuestionEl,
    getAutoExplanationFromFcQuestion,
    getExplanation,
};
