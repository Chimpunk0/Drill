// ── FLASHCARD MODE ────────────────────────────────────────────────────────
function getActiveSectionIds() {
    return normalizeSectionIds(
        Array.from(
            document.querySelectorAll(
                '#filter-list input[type="checkbox"]:checked',
            ),
        ).map((cb) => cb.value),
    );
}

function buildFcQueue(sectionIds = getActiveSectionIds()) {
    const activeSections = normalizeSectionIds(sectionIds);
    const allQuestions = [];
    activeSections.forEach((secId) => {
        const sec = document.getElementById(secId);
        if (!sec) return;
        sec.querySelectorAll(".question").forEach((q) => {
            allQuestions.push(refreshFlashcardCardFromDom({ qId: q.id }));
        });
    });
    // Fisher-Yates shuffle
    for (let i = allQuestions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allQuestions[i], allQuestions[j]] = [
            allQuestions[j],
            allQuestions[i],
        ];
    }
    return allQuestions;
}

function startNewFlashcardsSession(sectionIds = getActiveSectionIds()) {
    fcSectionIds = normalizeSectionIds(sectionIds);
    fcQueue = buildFcQueue(fcSectionIds);
    fcIndex = 0;
    fcCorrect = 0;
    fcWrong = 0;
    fcSessionInitialLength = fcQueue.length;
    fcAnswered = false;
}

function buildMergedFlashcardSession(savedSession, targetSectionIds) {
    if (!isFlashcardSessionValid(savedSession)) return null;
    const normalizedTarget = normalizeSectionIds(targetSectionIds);
    const targetQueue = buildFcQueue(normalizedTarget);
    const targetIds = new Set(targetQueue.map((card) => card.qId));
    const savedIds = new Set(savedSession.queue.map((card) => card.qId));
    const canReuseSavedQueue = savedSession.queue.every((card) =>
        targetIds.has(card.qId),
    );
    if (!canReuseSavedQueue) return null;

    const addedCards = targetQueue.filter((card) => !savedIds.has(card.qId));
    return {
        ...savedSession,
        sectionIds: normalizedTarget,
        queue: [...savedSession.queue, ...addedCards],
        sessionInitialLength:
            (savedSession.sessionInitialLength || savedSession.queue.length) +
            addedCards.length,
        updatedAt: Date.now(),
    };
}

function resolveFlashcardSession(sectionIds, forceNew = false) {
    const normalizedSectionIds = normalizeSectionIds(sectionIds);
    if (forceNew) {
        startNewFlashcardsSession(normalizedSectionIds);
        return null;
    }

    const exactSession = loadFlashcardProgress(normalizedSectionIds);
    if (exactSession) {
        if (isFlashcardSessionValid(exactSession)) {
            applyFlashcardSession(exactSession);
            return exactSession;
        }
        clearFlashcardProgress(normalizedSectionIds);
    }

    const allProgress = loadAllFlashcardProgress();
    const mergeCandidate = Object.values(allProgress)
        .filter((session) => {
            if (!isFlashcardSessionValid(session)) return false;
            if (
                getFlashcardSectionKey(session.sectionIds) ===
                getFlashcardSectionKey(normalizedSectionIds)
            ) {
                return false;
            }
            return normalizeSectionIds(session.sectionIds).every((id) =>
                normalizedSectionIds.includes(id),
            );
        })
        .sort((a, b) => {
            const sectionDiff = b.sectionIds.length - a.sectionIds.length;
            if (sectionDiff !== 0) return sectionDiff;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        })[0];

    if (mergeCandidate) {
        const mergedSession = buildMergedFlashcardSession(
            mergeCandidate,
            normalizedSectionIds,
        );
        if (mergedSession) {
            applyFlashcardSession(mergedSession);
            saveFlashcardProgress();
            return mergedSession;
        }
    }

    startNewFlashcardsSession(normalizedSectionIds);
    return null;
}

function openFlashcards(forceNew = false) {
    const selectedSectionIds = getActiveSectionIds();
    const restorableSession = resolveFlashcardSession(
        selectedSectionIds,
        forceNew,
    );
    if (fcQueue.length === 0) {
        clearFlashcardProgress(fcSectionIds);
        showToast("No sections are selected.");
        return;
    }
    window.syncSectionFilterSelection?.(fcSectionIds);
    resetFlashcardFooter();
    setFlashcardsActive(true);
    if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderFcCard(restorableSession?.currentCard || null);
}

function applyFlashcardsSectionFilter(sectionIds = getActiveSectionIds()) {
    const flashcardView = document.getElementById("flashcard-view");
    if (!flashcardView?.classList.contains("active")) return false;

    const targetSectionIds = normalizeSectionIds(sectionIds);
    if (targetSectionIds.length === 0) return false;

    if (
        getFlashcardSectionKey(targetSectionIds) ===
            getFlashcardSectionKey(fcSectionIds) &&
        Array.isArray(fcQueue) &&
        fcQueue.length > 0
    ) {
        if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
        return true;
    }

    saveFlashcardProgress({ isOpen: false });
    const restorableSession = resolveFlashcardSession(targetSectionIds, false);
    if (fcQueue.length === 0) {
        clearFlashcardProgress(fcSectionIds);
        setFlashcardsActive(false);
        showToast("No questions in the selected sections.");
        return false;
    }
    resetFlashcardFooter();
    if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderFcCard(restorableSession?.currentCard || null);
    return true;
}

function resetFlashcardsProgress() {
    clearFlashcardProgress(fcSectionIds);
    openFlashcards(true);
}

function closeFlashcards() {
    saveFlashcardProgress();
    setFlashcardsActive(false);
    saveFlashcardProgress();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function restoreFlashcardSession(session) {
    applyFlashcardSession(session);
    window.syncSectionFilterSelection?.(fcSectionIds);
    resetFlashcardFooter();
    setFlashcardsActive(true);
    if (window.innerWidth <= 768 && sidebarVisible) toggleSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderFcCard(session.currentCard || null);
}

function maybeResumeFlashcardsSession() {
    const resumable = Object.values(loadAllFlashcardProgress())
        .filter(
            (session) => session.isOpen && isFlashcardSessionValid(session),
        )
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    if (resumable) restoreFlashcardSession(resumable);
}

function submitCurrentFlashcardText() {
    const input = document.getElementById("fc-text-input");
    if (!input) return;
    fcSubmitText(
        input.dataset.fcQid,
        input.dataset.fcKeywords || "",
        input.dataset.fcCorrect,
        input.dataset.fcAnswerMode || "",
    );
}

function updateFcProgress() {
    const total = fcQueue.length;
    const done = fcIndex; // cards already answered (0-based before current)
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const left = total - done;
    document.getElementById("fc-progress-text").textContent =
        `Question ${Math.min(done + 1, total)} of ${total}`;
    document.getElementById("fc-progress-pct").textContent =
        pct + "%";
    document.getElementById("fc-progress-fill").style.width =
        pct + "%";
    document.getElementById("fc-correct-count").textContent =
        `${fcCorrect} correct`;
    document.getElementById("fc-wrong-count").textContent =
        `${fcWrong} wrong`;
    document.getElementById("fc-left-count").textContent =
        `${Math.max(left, 0)} left`;
}

function setFcVerdict(verdict) {
    const card = document.querySelector("#flashcard-view .fc-container");
    if (!card) return;
    if (verdict) card.dataset.verdict = verdict;
    else delete card.dataset.verdict;
}

function renderFcCard(snapshot = null) {
    fcAnswered = snapshot ? !!snapshot.answered : false;
    setFcVerdict(null);
    resetFlashcardFooter();
    updateFcProgress();

    if (fcIndex >= fcQueue.length) {
        renderFcFinal();
        return;
    }

    const q = fcQueue[fcIndex];
    const body = document.getElementById("fc-body");

    // Shuffle options for radio questions
    let opts = [...q.options];
    for (let i = opts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [opts[i], opts[j]] = [opts[j], opts[i]];
    }

    const getOptionLetter = (index) =>
        index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
    let optionsHTML = "";
    if (q.kind === "radio") {
        optionsHTML =
            `<div class="fc-options">` +
            opts
                .map(
                    (o, i) => `
                <button class="fc-option" data-fc-value="${o.value}" data-fc-correct="${q.correctVal}" data-fc-qid="${q.qId}">
                    <span class="fc-option-letter">${getOptionLetter(i)}</span>
                    <span class="fc-option-answer"><span class="answer-ink">${o.html}</span></span>
                </button>`,
                )
                .join("") +
            `</div>`;
    } else if (q.kind === "checkbox") {
        optionsHTML = `
            <div class="fc-options fc-options-multi">
                ${opts
                    .map(
                        (o, i) => `
                    <button class="fc-option fc-option-multi" data-fc-value="${o.value}" data-fc-correct="${q.correctVal}" data-fc-qid="${q.qId}" data-fc-kind="checkbox">
                        <span class="fc-option-letter">${getOptionLetter(i)}</span>
                        <span class="fc-option-answer"><span class="answer-ink">${o.html}</span></span>
                    </button>`,
                    )
                    .join("")}
            </div>
            <button class="fc-submit-text" data-fc-submit-multi="true">Confirm selection</button>
        `;
    } else if (q.kind === "cloze" || q.kind === "word_order") {
        const sourceQuestion = document.getElementById(q.qId);
        let interactiveHTML = "";
        if (sourceQuestion) {
            const clone = sourceQuestion.cloneNode(true);
            clone.querySelector(".question-label")?.remove();
            clone.querySelector(".question-audio")?.remove();
            clone.querySelector(".question-image")?.remove();
            clone.querySelector(".feedback")?.remove();
            // Avoid duplicate element IDs inside flashcard overlay
            clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
            // Reset inputs & states in flashcard copy
            clone.querySelectorAll('input[type="text"]').forEach((el) => (el.value = ""));
            clone.querySelectorAll("select.cloze-select").forEach((el) => (el.value = ""));
            clone.querySelectorAll(".cloze-slot").forEach((slot) => {
                slot.dataset.value = "";
                slot.draggable = false;
                slot.classList.remove("is-filled", "is-active", "correct", "wrong");
                const txt = slot.querySelector(".cloze-slot-text");
                if (txt) txt.textContent = "...";
            });
            clone.querySelectorAll(".cloze-bank-chip").forEach((chip) => {
                chip.classList.remove("is-used");
            });
            clone.querySelectorAll(".cloze-blank-wrap").forEach((wrap) => {
                wrap.classList.remove("is-correct", "is-wrong", "is-unanswered");
                const badge = wrap.querySelector(".cloze-blank-badge");
                if (badge) badge.textContent = "";
                const corr = wrap.querySelector(".cloze-blank-correction");
                if (corr) {
                    corr.hidden = true;
                    corr.textContent = "";
                }
            });
            clone.querySelectorAll(".word-order-item").forEach((item) => {
                const tray = item.querySelector("[data-order-tray]");
                const pool = item.querySelector("[data-order-pool]");
                if (tray && pool) {
                    Array.from(tray.querySelectorAll(".word-order-tile")).forEach((tile) => {
                        tile.classList.remove("tile-correct", "tile-wrong");
                        pool.appendChild(tile);
                    });
                    const ph = tray.querySelector(".word-order-tray-placeholder");
                    if (ph) ph.hidden = false;
                }
                item.classList.remove("is-correct", "is-wrong", "is-unanswered");
                const fb = item.querySelector(".word-order-item-feedback");
                if (fb) {
                    fb.hidden = true;
                    fb.innerHTML = "";
                }
            });
            interactiveHTML = clone.innerHTML;
        }
        optionsHTML = `
            <div class="fc-interactive-card" data-fc-interactive-kind="${q.kind}" data-fc-qid="${q.qId}">
                ${interactiveHTML}
            </div>
            <button class="fc-submit-text" data-fc-submit-interactive="true">Check</button>
        `;
    } else {
        const hint = document
            .getElementById(q.qId)
            ?.querySelector(".text-answer-hint");
        const hintHTML = hint
            ? `<div class="fc-text-hint">${hint.innerHTML}</div>`
            : "";
        optionsHTML = `<div class="fc-text-wrap">
            <input class="fc-text-input" id="fc-text-input" type="text" placeholder="Type your answer..." autocomplete="off" spellcheck="false"
                data-fc-qid="${q.qId}" data-fc-keywords="${(q.keywords || "").replace(/"/g, "&quot;")}" data-fc-correct="${q.correctVal}" data-fc-answer-mode="${(q.answerMode || "").replace(/"/g, "&quot;")}">
            ${hintHTML}
            <button class="fc-submit-text" data-fc-submit="true">Check</button>
        </div>`;
    }

    const explanation = getExplanation(
        q.qId,
        getAutoExplanationFromFcQuestion(q),
    );
    body.innerHTML = `
        <div class="fc-question-row">
            <span class="fc-question-badge">${fcIndex + 1}</span>
            <div class="fc-question-text">${q.labelHTML}</div>
        </div>
        ${q.audioHTML ? `<div class="fc-question-audio">${q.audioHTML}</div>` : ""}
        ${q.imageHTML ? `<div class="fc-question-image">${q.imageHTML}</div>` : ""}
        ${optionsHTML}
        <div class="fc-feedback" id="fc-feedback"></div>
    `;
    window.normalizeQuizMediaUrls?.(body);

    if (snapshot) {
        restoreFlashcardSnapshot(snapshot);
    }

    const hintEl = document.getElementById("fc-hint");
    if (hintEl && !fcAnswered) {
        hintEl.textContent =
            q.kind === "radio"
                ? "1–9 to answer · ← back"
                : q.kind === "checkbox"
                  ? "1–9 to toggle · Enter to check"
                  : q.kind === "cloze" || q.kind === "word_order"
                    ? "Complete the exercise, then click Check"
                    : "Enter to check";
    }

    saveFlashcardProgress();

    // focus text input
    if (q.kind === "text" && !fcAnswered) {
        setTimeout(() => {
            const inp = document.getElementById("fc-text-input");
            if (inp) inp.focus();
        }, 50);
    }
}

function fcShowFeedback(isCorrect, correctText, qId, extraText = null) {
    if (fcAnswered) return;
    fcAnswered = true;
    if (isCorrect) fcCorrect++;
    else fcWrong++;
    updateFcProgress();

    const fb = document.getElementById("fc-feedback");
    const exp = getExplanation(qId, getAutoExplanationFromFcQuestion(fcQueue[fcIndex]));
    const correctBlock =
        !isCorrect && correctText
            ? `<div class="fc-correct-answer">Correct answer: ${escapeHtml(correctText)}</div>`
            : "";
    const extraBlock = extraText
        ? `<div class="fc-feedback-partial">${escapeHtml(extraText)}</div>`
        : "";
    const expBlock = exp
        ? `<div class="fc-explanation">${renderExplanationHTML(exp)}</div>`
        : "";

    setFcVerdict(isCorrect ? "correct" : "wrong");
    fb.className =
        "fc-feedback active " + (isCorrect ? "correct" : "wrong");
    fb.innerHTML =
        (isCorrect ? "Correct!" : "Incorrect.") +
        extraBlock +
        correctBlock +
        expBlock;
    fb.scrollIntoView({ block: "nearest" });

    document.getElementById("fc-next-btn").disabled = false;
    document.getElementById("fc-hint").textContent =
        "Press Enter or →";

    // keyboard shortcut for next
    document.getElementById("fc-next-btn").focus();
    saveFlashcardProgress();
}

function fcSelectOption(btn, selectedVal, correctVal, qId) {
    if (fcAnswered) return;
    syncFlashcardRadioAnswer(qId, selectedVal);
    // Disable all options
    document
        .querySelectorAll(".fc-option")
        .forEach((b) => (b.disabled = true));
    const isCorrect = selectedVal === correctVal;
    btn.classList.add(isCorrect ? "correct" : "wrong");
    if (!isCorrect) {
        document.querySelectorAll(".fc-option").forEach((b) => {
            if (b.dataset.fcValue === correctVal) b.classList.add("correct");
        });
        fcQueue.push({ ...fcQueue[fcIndex] });
    }
    const correctText = fcGetCorrectText(qId, correctVal);
    fcShowFeedback(isCorrect, isCorrect ? null : correctText, qId);
}

function fcToggleMultiOption(btn) {
    if (fcAnswered) return;
    btn.classList.toggle("selected");
    saveFlashcardProgress();
}

function fcSubmitMulti(qId, correctVal) {
    if (fcAnswered) return;
    const buttons = Array.from(document.querySelectorAll(".fc-option"));
    const selectedValues = buttons
        .filter((btn) => btn.classList.contains("selected"))
        .map((btn) => btn.dataset.fcValue);
    if (selectedValues.length === 0) return;

    const correctValues = parseMultiAnswerValues(correctVal);
    const isCorrect =
        selectedValues.length === correctValues.length &&
        selectedValues.every((value) => correctValues.includes(value));
    const partialText = getPartialMultiAnswerText(selectedValues, correctValues);

    syncFlashcardCheckboxAnswer(qId, selectedValues);
    buttons.forEach((btn) => {
        btn.disabled = true;
        const value = btn.dataset.fcValue;
        const shouldBeSelected = correctValues.includes(value);
        const isSelected = selectedValues.includes(value);
        if (shouldBeSelected) btn.classList.add("correct");
        if (shouldBeSelected && !isSelected) btn.classList.add("partial-correct");
        if (isSelected && !shouldBeSelected) btn.classList.add("wrong");
    });
    if (!isCorrect) {
        fcQueue.push({ ...fcQueue[fcIndex] });
    }
    const correctText = fcGetCorrectText(qId, correctVal);
    fcShowFeedback(
        isCorrect,
        isCorrect ? null : correctText,
        qId,
        partialText,
    );
}

function fcGetCorrectText(qId, correctVal) {
    const q = fcQueue[fcIndex];
    if (!q) return correctVal;
    const values = parseMultiAnswerValues(correctVal);
    const matches = q.options.filter((o) => values.includes(o.value));
    if (matches.length > 0) {
        return matches
            .map((opt) => {
                const tmp = document.createElement("div");
                tmp.innerHTML = opt.html;
                return tmp.textContent.trim().substring(0, 120);
            })
            .join(" / ");
    }
    return correctVal;
}

function fcSubmitInteractive(qId, kind) {
    if (fcAnswered) return;
    const card = document.querySelector(".fc-interactive-card");
    if (!card) return;
    const res =
        kind === "word_order"
            ? window.evaluateWordOrderContainer?.(card)
            : window.evaluateClozeContainer?.(card);
    if (!res) return;

    card.dataset.locked = "true";
    card.querySelectorAll("input, select, button").forEach((el) => {
        el.disabled = true;
    });
    const submitBtn = document.querySelector("[data-fc-submit-interactive]");
    if (submitBtn) submitBtn.disabled = true;

    const isCorrect = res.isFullyCorrect;
    if (!isCorrect) {
        fcQueue.push({ ...fcQueue[fcIndex] });
    }
    const extraText = isCorrect
        ? null
        : `${res.score} / ${res.total} correct`;
    fcShowFeedback(isCorrect, null, qId, extraText);
}

function fcSubmitText(qId, keywords, correctVal, answerMode = null) {
    if (fcAnswered) return;
    const inp = document.getElementById("fc-text-input");
    if (!inp) return;
    const userVal = inp.value.trim().toLowerCase();
    if (!userVal) {
        inp.focus();
        return;
    }

    let isCorrect = false;
    let partialText = null;
    if (keywords) {
        const evaluation = evaluateTextKeywordAnswer(userVal, keywords, answerMode);
        isCorrect = evaluation.isCorrect;
        partialText = getPartialTextKeywordAnswerText(
            evaluation.matchedCount,
            evaluation.totalCount,
        );
    } else if (correctVal !== "text") {
        isCorrect = userVal === correctVal.toLowerCase();
    }

    syncFlashcardTextAnswer(qId, inp.value);
    inp.classList.add(isCorrect ? "correct" : "wrong");
    inp.disabled = true;

    // Show accepted answers
    const accepted = keywords
        ? parseTextKeywords(keywords)
        : correctVal !== "text"
          ? [correctVal]
          : [];
    const correctText = accepted.length ? accepted.join(" / ") : null;
    if (!isCorrect) {
        fcQueue.push({ ...fcQueue[fcIndex] });
    }
    fcShowFeedback(
        isCorrect,
        isCorrect ? null : correctText,
        qId,
        partialText,
    );
}

// Animate the card swap: the answered card is tossed aside and the next one
// is lifted off the stack. Falls back to an instant swap without support.
function withCardTransition(update, direction = "forward") {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduceMotion) {
        update();
        return;
    }
    root.classList.add("vt-card");
    root.classList.toggle("vt-card-back", direction === "back");
    const transition = document.startViewTransition(update);
    transition.finished.finally(() =>
        root.classList.remove("vt-card", "vt-card-back"),
    );
}

function fcNext() {
    withCardTransition(() => {
        fcIndex++;
        if (fcIndex >= fcQueue.length) {
            renderFcFinal();
            return;
        }
        renderFcCard();
    });
}

function fcPrev() {
    if (fcIndex <= 0) return;
    withCardTransition(() => {
        fcIndex--;
        renderFcCard();
    }, "back");
}

document.addEventListener("keydown", (e) => {
    const target = e.target;
    const isTyping =
        target &&
        (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isCommandPaletteOpen()) closeCommandPalette();
        else openCommandPalette();
        return;
    }
    if (isCommandPaletteOpen()) {
        if (e.key === "Escape") {
            closeCommandPalette();
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            runFirstVisibleCommand();
            return;
        }
    }
    if (capturingShortcut) {
        if (e.key === "Escape") {
            capturingShortcut = false;
            const hint = document.getElementById("shortcut-capture-hint");
            if (hint) hint.textContent = "";
            return;
        }
        if (saveSidebarShortcut(e)) e.preventDefault();
        return;
    }
    const overlay = document.getElementById("shortcut-settings-overlay");
    if (
        e.key === "Escape" &&
        overlay &&
        overlay.classList.contains("visible")
    ) {
        closeShortcutSettings();
        return;
    }
    const flashcardOverlay = document.getElementById("flashcard-view");
    const flashcardsOpen =
        flashcardOverlay && flashcardOverlay.classList.contains("active");
    if (flashcardsOpen) {
        if (target?.closest?.("#sidebar")) return;
        const currentFlashcard = fcQueue[fcIndex];
        if (e.key === "Escape") {
            closeFlashcards();
            return;
        }
        if (isTyping && e.key === "Enter" && !fcAnswered) {
            e.preventDefault();
            submitCurrentFlashcardText();
            return;
        }
        if (
            !isTyping &&
            e.key === "Enter" &&
            !fcAnswered &&
            currentFlashcard &&
            currentFlashcard.kind === "checkbox"
        ) {
            e.preventDefault();
            fcSubmitMulti(currentFlashcard.qId, currentFlashcard.correctVal);
            return;
        }
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            fcPrev();
            return;
        }
        if ((e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") && fcAnswered) {
            e.preventDefault();
            fcNext();
            return;
        }
        if (!isTyping && /^[1-9]$/.test(e.key) && !fcAnswered) {
            const index = Number(e.key) - 1;
            const option = document.querySelectorAll(".fc-option")[index];
            if (option) {
                e.preventDefault();
                option.click();
            }
        }
        return;
    }
    if (shortcutMatches(e, getSidebarShortcut())) {
        e.preventDefault();
        toggleSidebar();
    }
});

function renderFcFinal() {
    const total = fcQueue.length;
    const pct =
        total > 0 ? Math.round((fcCorrect / total) * 100) : 0;
    const extraRetries = Math.max(total - fcSessionInitialLength, 0);
    const { message, tier } = getGradeTier(pct);
    setFcVerdict(null);

    document.getElementById("fc-body").innerHTML = `
        <div class="fc-final" data-tier="${tier}">
            ${renderGradeCircle(pct)}
            <div class="result-message">${message}</div>
            <div class="fc-final-detail">
                <strong>${fcCorrect} / ${total}</strong> &nbsp;·&nbsp; ${fcCorrect} correct, ${fcWrong} wrong
            </div>
            <div class="fc-final-detail">
                ${extraRetries > 0 ? `Extra returned questions: ${extraRetries}` : "No extra returned questions"}
            </div>
            <div class="fc-final-actions">
                <button class="fc-btn fc-btn-next" data-fc-action="restart">Restart (shuffle)</button>
                <button class="fc-btn fc-btn-end" data-fc-action="close">Close</button>
            </div>
        </div>`;
    countUpPercent(
        document.querySelector("#fc-body .result-percent-value"),
        pct,
    );
    document.getElementById("fc-footer").style.display = "none";
    document.getElementById("fc-progress-fill").style.width =
        "100%";
    document.getElementById("fc-progress-text").textContent =
        `Hotovo! ${total} z ${total}`;
    document.getElementById("fc-progress-pct").textContent = "100%";
    document.getElementById("fc-left-count").textContent =
        "0 left";
    clearFlashcardProgress(fcSectionIds);
}

Object.assign(window, {
    getActiveSectionIds,
    buildFcQueue,
    startNewFlashcardsSession,
    buildMergedFlashcardSession,
    resolveFlashcardSession,
    openFlashcards,
    applyFlashcardsSectionFilter,
    resetFlashcardsProgress,
    closeFlashcards,
    restoreFlashcardSession,
    maybeResumeFlashcardsSession,
    submitCurrentFlashcardText,
    updateFcProgress,
    renderFcCard,
    fcShowFeedback,
    fcSelectOption,
    fcToggleMultiOption,
    fcSubmitMulti,
    fcGetCorrectText,
    fcSubmitInteractive,
    fcSubmitText,
    fcNext,
    fcPrev,
    renderFcFinal,
});

export {
    getActiveSectionIds,
    buildFcQueue,
    startNewFlashcardsSession,
    buildMergedFlashcardSession,
    resolveFlashcardSession,
    openFlashcards,
    applyFlashcardsSectionFilter,
    resetFlashcardsProgress,
    closeFlashcards,
    restoreFlashcardSession,
    maybeResumeFlashcardsSession,
    submitCurrentFlashcardText,
    updateFcProgress,
    renderFcCard,
    fcShowFeedback,
    fcSelectOption,
    fcToggleMultiOption,
    fcSubmitMulti,
    fcGetCorrectText,
    fcSubmitInteractive,
    fcSubmitText,
    fcNext,
    fcPrev,
    renderFcFinal,
};
