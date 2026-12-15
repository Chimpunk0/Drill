// Pure Anki SM-2 / V3 spaced repetition scheduler.
// Zero DOM dependencies so every transition, rollover, and edge case is unit-testable.

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const RATINGS = ["again", "hard", "good", "easy"];

const DEFAULT_SRS_CONFIG = Object.freeze({
    learningSteps: [1, 10], // minutes
    relearningSteps: [10], // minutes
    graduatingInterval: 1, // days
    easyInterval: 4, // days
    startingEase: 2.5,
    minEase: 1.3,
    hardMultiplier: 1.2,
    easyBonus: 1.3,
    lapseNewInterval: 0, // fraction of previous interval (0 => lapseMinInterval)
    lapseMinInterval: 1, // days
    maxInterval: 36500, // days (100 years)
    leechThreshold: 8,
    newPerDay: 20,
    learnAheadMs: 20 * MS_PER_MINUTE,
    rolloverHour: 4, // 4:00 AM local day boundary
});

function fnv1aHash(input) {
    const str = String(input || "");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function computeCardFingerprint(promptText, answerText) {
    const norm = (s) =>
        String(s || "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
    return fnv1aHash(`${norm(promptText)}\u0000${norm(answerText)}`).toString(36);
}

/**
 * DST-safe local study day number anchored at `rolloverHour` (default 4:00 AM).
 * Adjacent local calendar days always differ by exactly 1, even across 23h/25h DST days.
 */
function getStudyDay(nowMs = Date.now(), rolloverHour = DEFAULT_SRS_CONFIG.rolloverHour) {
    const d = new Date(nowMs);
    if (d.getHours() < rolloverHour) {
        d.setDate(d.getDate() - 1);
    }
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY);
}

/**
 * Returns the local epoch timestamp (ms) when a given integer studyDay starts
 * (i.e. at `rolloverHour`:00 local time on that calendar day).
 */
function getStudyDayStartMs(studyDay, rolloverHour = DEFAULT_SRS_CONFIG.rolloverHour) {
    const utc = new Date(studyDay * MS_PER_DAY);
    return new Date(
        utc.getUTCFullYear(),
        utc.getUTCMonth(),
        utc.getUTCDate(),
        rolloverHour,
        0,
        0,
        0,
    ).getTime();
}

function createNewCard(id, fp = "", cfg = DEFAULT_SRS_CONFIG) {
    return {
        id: String(id),
        s: "new",
        dueAt: 0,
        dueDay: null,
        ivl: 0,
        ease: cfg.startingEase,
        step: 0,
        reps: 0,
        lapses: 0,
        fp: String(fp || ""),
    };
}

/**
 * Deterministic Anki-style interval fuzz for review intervals >= 2.5 days.
 * Seeded from (cardId, reps, rawDays) so previews and tests are deterministic.
 */
function applyDeterministicFuzz(rawDays, cardId, reps, minBound, maxBound) {
    const clampedBase = Math.max(minBound, Math.min(maxBound, Math.round(rawDays)));
    if (rawDays < 2.5) return clampedBase;

    let delta;
    if (rawDays < 7) {
        delta = Math.max(1, Math.round(rawDays * 0.15));
    } else if (rawDays < 20) {
        delta = Math.max(1, Math.round(rawDays * 0.1));
    } else {
        delta = Math.max(2, Math.round(rawDays * 0.05));
    }

    const low = Math.max(minBound, Math.round(rawDays) - delta);
    const high = Math.min(maxBound, Math.round(rawDays) + delta);
    if (low >= high) return low;

    const span = high - low + 1;
    const h = fnv1aHash(`${cardId}:${reps}:${Math.round(rawDays)}`);
    return low + (h % span);
}

function formatInterval({ minutes = null, days = null }) {
    if (minutes !== null) {
        const rounded = Math.max(1, Math.round(minutes));
        if (rounded < 60) return `${rounded}m`;
        const hours = Math.round((rounded / 60) * 10) / 10;
        if (hours < 24) return `${hours}h`;
        const d = Math.round(rounded / 1440);
        return `${d}d`;
    }
    const d = Math.max(1, Math.round(days || 1));
    if (d < 30) return `${d}d`;
    if (d < 365) {
        const months = Math.round((d / 30) * 10) / 10;
        return `${months}mo`;
    }
    const years = Math.round((d / 365) * 10) / 10;
    return `${years}y`;
}

function computeLearningHardMinutes(steps, stepIndex) {
    if (!steps.length) return 1;
    if (steps.length === 1) {
        return Math.max(1, Math.round(steps[0] * 1.5));
    }
    if (stepIndex === 0) {
        return Math.max(1, Math.round((steps[0] + steps[1]) / 2));
    }
    return steps[Math.min(stepIndex, steps.length - 1)];
}

/**
 * Pure transition: schedule(card, rating, now, cfg) -> { card: nextCard, intervalLabel, isIntraday, delayMinutes, intervalDays }
 */
function schedule(card, rating, now = Date.now(), userCfg = {}) {
    const cfg = { ...DEFAULT_SRS_CONFIG, ...userCfg };
    const today = getStudyDay(now, cfg.rolloverHour);
    const base = {
        ...createNewCard(card?.id || "", card?.fp || "", cfg),
        ...(card || {}),
    };
    const nextReps = (base.reps || 0) + 1;
    const curEase = Math.max(cfg.minEase, base.ease || cfg.startingEase);

    // ── NEW / LEARNING ───────────────────────────────────────────────────
    if (base.s === "new" || base.s === "learning") {
        const steps = cfg.learningSteps.length ? cfg.learningSteps : [1, 10];
        const stepIdx = base.s === "new" ? 0 : Math.min(base.step || 0, steps.length - 1);

        if (rating === "again") {
            const delayMin = steps[0];
            return {
                card: {
                    ...base,
                    s: "learning",
                    step: 0,
                    dueAt: now + delayMin * MS_PER_MINUTE,
                    dueDay: null,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ minutes: delayMin }),
                isIntraday: true,
                delayMinutes: delayMin,
                intervalDays: 0,
            };
        }

        if (rating === "hard") {
            const delayMin = computeLearningHardMinutes(steps, stepIdx);
            return {
                card: {
                    ...base,
                    s: "learning",
                    step: stepIdx,
                    dueAt: now + delayMin * MS_PER_MINUTE,
                    dueDay: null,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ minutes: delayMin }),
                isIntraday: true,
                delayMinutes: delayMin,
                intervalDays: 0,
            };
        }

        if (rating === "good") {
            if (stepIdx + 1 < steps.length) {
                const nextStep = stepIdx + 1;
                const delayMin = steps[nextStep];
                return {
                    card: {
                        ...base,
                        s: "learning",
                        step: nextStep,
                        dueAt: now + delayMin * MS_PER_MINUTE,
                        dueDay: null,
                        ease: curEase,
                        reps: nextReps,
                    },
                    intervalLabel: formatInterval({ minutes: delayMin }),
                    isIntraday: true,
                    delayMinutes: delayMin,
                    intervalDays: 0,
                };
            }
            const gradDays = Math.min(cfg.maxInterval, Math.max(1, cfg.graduatingInterval));
            return {
                card: {
                    ...base,
                    s: "review",
                    step: 0,
                    ivl: gradDays,
                    dueDay: today + gradDays,
                    dueAt: 0,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ days: gradDays }),
                isIntraday: false,
                delayMinutes: 0,
                intervalDays: gradDays,
            };
        }

        // easy -> immediate graduation
        const easyDays = applyDeterministicFuzz(
            cfg.easyInterval,
            base.id,
            base.reps || 0,
            Math.min(cfg.maxInterval, cfg.graduatingInterval + 1),
            cfg.maxInterval,
        );
        return {
            card: {
                ...base,
                s: "review",
                step: 0,
                ivl: easyDays,
                dueDay: today + easyDays,
                dueAt: 0,
                ease: curEase,
                reps: nextReps,
            },
            intervalLabel: formatInterval({ days: easyDays }),
            isIntraday: false,
            delayMinutes: 0,
            intervalDays: easyDays,
        };
    }

    // ── RELEARNING ───────────────────────────────────────────────────────
    if (base.s === "relearning") {
        const steps = cfg.relearningSteps.length ? cfg.relearningSteps : [10];
        const stepIdx = Math.min(base.step || 0, steps.length - 1);
        const postIvl = Math.min(
            cfg.maxInterval,
            Math.max(cfg.lapseMinInterval, base.ivl || cfg.lapseMinInterval),
        );

        if (rating === "again") {
            const delayMin = steps[0];
            return {
                card: {
                    ...base,
                    s: "relearning",
                    step: 0,
                    dueAt: now + delayMin * MS_PER_MINUTE,
                    dueDay: null,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ minutes: delayMin }),
                isIntraday: true,
                delayMinutes: delayMin,
                intervalDays: 0,
            };
        }

        if (rating === "hard") {
            const delayMin = computeLearningHardMinutes(steps, stepIdx);
            return {
                card: {
                    ...base,
                    s: "relearning",
                    step: stepIdx,
                    dueAt: now + delayMin * MS_PER_MINUTE,
                    dueDay: null,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ minutes: delayMin }),
                isIntraday: true,
                delayMinutes: delayMin,
                intervalDays: 0,
            };
        }

        if (rating === "good") {
            if (stepIdx + 1 < steps.length) {
                const nextStep = stepIdx + 1;
                const delayMin = steps[nextStep];
                return {
                    card: {
                        ...base,
                        s: "relearning",
                        step: nextStep,
                        dueAt: now + delayMin * MS_PER_MINUTE,
                        dueDay: null,
                        ease: curEase,
                        reps: nextReps,
                    },
                    intervalLabel: formatInterval({ minutes: delayMin }),
                    isIntraday: true,
                    delayMinutes: delayMin,
                    intervalDays: 0,
                };
            }
            return {
                card: {
                    ...base,
                    s: "review",
                    step: 0,
                    ivl: postIvl,
                    dueDay: today + postIvl,
                    dueAt: 0,
                    ease: curEase,
                    reps: nextReps,
                },
                intervalLabel: formatInterval({ days: postIvl }),
                isIntraday: false,
                delayMinutes: 0,
                intervalDays: postIvl,
            };
        }

        // easy from relearning
        const rawEasy = Math.max(postIvl + 1, cfg.easyInterval);
        const easyDays = applyDeterministicFuzz(
            rawEasy,
            base.id,
            base.reps || 0,
            Math.min(cfg.maxInterval, postIvl + 1),
            cfg.maxInterval,
        );
        return {
            card: {
                ...base,
                s: "review",
                step: 0,
                ivl: easyDays,
                dueDay: today + easyDays,
                dueAt: 0,
                ease: curEase,
                reps: nextReps,
            },
            intervalLabel: formatInterval({ days: easyDays }),
            isIntraday: false,
            delayMinutes: 0,
            intervalDays: easyDays,
        };
    }

    // ── REVIEW ───────────────────────────────────────────────────────────
    const curIvl = Math.max(1, base.ivl || 1);
    const daysLate = base.dueDay != null ? Math.max(0, today - base.dueDay) : 0;

    if (rating === "again") {
        const nextEase = Math.max(cfg.minEase, Number((curEase - 0.2).toFixed(4)));
        const nextLapses = (base.lapses || 0) + 1;
        const lapsedIvl = Math.min(
            cfg.maxInterval,
            Math.max(cfg.lapseMinInterval, Math.round(curIvl * cfg.lapseNewInterval)),
        );
        const steps = cfg.relearningSteps;
        if (steps.length > 0) {
            const delayMin = steps[0];
            return {
                card: {
                    ...base,
                    s: "relearning",
                    step: 0,
                    ivl: lapsedIvl,
                    dueAt: now + delayMin * MS_PER_MINUTE,
                    dueDay: null,
                    ease: nextEase,
                    reps: nextReps,
                    lapses: nextLapses,
                },
                intervalLabel: formatInterval({ minutes: delayMin }),
                isIntraday: true,
                delayMinutes: delayMin,
                intervalDays: 0,
            };
        }
        return {
            card: {
                ...base,
                s: "review",
                step: 0,
                ivl: lapsedIvl,
                dueDay: today + lapsedIvl,
                dueAt: 0,
                ease: nextEase,
                reps: nextReps,
                lapses: nextLapses,
            },
            intervalLabel: formatInterval({ days: lapsedIvl }),
            isIntraday: false,
            delayMinutes: 0,
            intervalDays: lapsedIvl,
        };
    }

    // Compute monotonically ordered Hard < Good < Easy intervals with deterministic fuzz.
    // Anki enforces hard >= curIvl + 1 when hardMultiplier > 1 so short intervals still progress.
    const hardMin =
        cfg.hardMultiplier > 1
            ? Math.min(cfg.maxInterval, curIvl + 1)
            : 1;
    const rawHard = Math.min(cfg.maxInterval, Math.max(hardMin, curIvl * cfg.hardMultiplier));
    const hardDays = applyDeterministicFuzz(rawHard, `${base.id}:hard`, base.reps || 0, hardMin, cfg.maxInterval);

    const rawGoodBase = (curIvl + daysLate / 2) * curEase;
    const goodMin = Math.min(cfg.maxInterval, Math.max(curIvl + 1, hardDays + 1));
    const goodDays = applyDeterministicFuzz(rawGoodBase, `${base.id}:good`, base.reps || 0, goodMin, cfg.maxInterval);

    const rawEasyBase = (curIvl + daysLate) * curEase * cfg.easyBonus;
    const easyMin = Math.min(cfg.maxInterval, goodDays + 1);
    const easyDays = applyDeterministicFuzz(rawEasyBase, `${base.id}:easy`, base.reps || 0, easyMin, cfg.maxInterval);

    if (rating === "hard") {
        const nextEase = Math.max(cfg.minEase, Number((curEase - 0.15).toFixed(4)));
        return {
            card: {
                ...base,
                s: "review",
                step: 0,
                ivl: hardDays,
                dueDay: today + hardDays,
                dueAt: 0,
                ease: nextEase,
                reps: nextReps,
            },
            intervalLabel: formatInterval({ days: hardDays }),
            isIntraday: false,
            delayMinutes: 0,
            intervalDays: hardDays,
        };
    }

    if (rating === "good") {
        return {
            card: {
                ...base,
                s: "review",
                step: 0,
                ivl: goodDays,
                dueDay: today + goodDays,
                dueAt: 0,
                ease: curEase,
                reps: nextReps,
            },
            intervalLabel: formatInterval({ days: goodDays }),
            isIntraday: false,
            delayMinutes: 0,
            intervalDays: goodDays,
        };
    }

    // easy
    const nextEase = Number((curEase + 0.15).toFixed(4));
    return {
        card: {
            ...base,
            s: "review",
            step: 0,
            ivl: easyDays,
            dueDay: today + easyDays,
            dueAt: 0,
            ease: nextEase,
            reps: nextReps,
        },
        intervalLabel: formatInterval({ days: easyDays }),
        isIntraday: false,
        delayMinutes: 0,
        intervalDays: easyDays,
    };
}

/**
 * Compute all four rating outcomes once (on answer reveal) so previews always
 * match the exact state applied on click.
 */
function getRatingPreviews(card, now = Date.now(), userCfg = {}) {
    const out = {};
    for (const r of RATINGS) {
        out[r] = schedule(card, r, now, userCfg);
    }
    return out;
}

/**
 * Reconciles a card's stored SRS state against its current content fingerprint.
 * If the question/answer changed (e.g. shifted position-based ID or edited text),
 * resets the card to new instead of attaching stale scheduling history.
 */
function resolveCardState(id, fp, storedCards, cfg = DEFAULT_SRS_CONFIG) {
    const existing = storedCards?.[id];
    if (!existing) {
        return { card: createNewCard(id, fp, cfg), wasReset: false };
    }
    if (existing.fp && fp && existing.fp !== fp) {
        return { card: createNewCard(id, fp, cfg), wasReset: true };
    }
    return {
        card: {
            ...createNewCard(id, fp, cfg),
            ...existing,
            id: String(id),
            fp: fp || existing.fp || "",
        },
        wasReset: false,
    };
}

function getEffectiveToday(todayObj, now = Date.now(), cfg = DEFAULT_SRS_CONFIG) {
    const todayDay = getStudyDay(now, cfg.rolloverHour);
    if (todayObj && todayObj.day === todayDay) {
        return {
            day: todayDay,
            newDone: todayObj.newDone || 0,
            reviewsDone: todayObj.reviewsDone || 0,
            againCount: todayObj.againCount || 0,
            extraNew: todayObj.extraNew || 0,
        };
    }
    return {
        day: todayDay,
        newDone: 0,
        reviewsDone: 0,
        againCount: 0,
        extraNew: 0,
    };
}

function getDeckSummary(deckItems, storedCards, todayObj, now = Date.now(), userCfg = {}) {
    const cfg = { ...DEFAULT_SRS_CONFIG, ...userCfg };
    const today = getEffectiveToday(todayObj, now, cfg);
    const dailyNewLimit = cfg.newPerDay + (today.extraNew || 0);
    const remainingNewBudget = Math.max(0, dailyNewLimit - today.newDone);

    const dueLearning = [];
    const waitingLearning = [];
    const dueReview = [];
    const futureReview = [];
    const newCards = [];

    for (const item of deckItems) {
        const { card } = resolveCardState(item.id, item.fp, storedCards, cfg);
        if (card.s === "learning" || card.s === "relearning") {
            if ((card.dueAt || 0) <= now) {
                dueLearning.push(card);
            } else {
                waitingLearning.push(card);
            }
        } else if (card.s === "review") {
            if ((card.dueDay ?? Infinity) <= today.day) {
                dueReview.push(card);
            } else {
                futureReview.push(card);
            }
        } else {
            newCards.push(card);
        }
    }

    dueLearning.sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
    waitingLearning.sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
    dueReview.sort((a, b) => (a.dueDay || 0) - (b.dueDay || 0));
    futureReview.sort((a, b) => (a.dueDay || 0) - (b.dueDay || 0));

    const cappedNew = newCards.slice(0, remainingNewBudget);
    const remainingNewBeyondCap = Math.max(0, newCards.length - cappedNew.length);

    return {
        today,
        dueLearning,
        waitingLearning,
        dueReview,
        futureReview,
        newCards: cappedNew,
        remainingNewBeyondCap,
        counts: {
            new: cappedNew.length,
            learning: dueLearning.length + waitingLearning.length,
            review: dueReview.length,
            dueNow: dueLearning.length + dueReview.length + cappedNew.length,
            totalInDeck: deckItems.length,
        },
    };
}

/**
 * Selects the next card to study (Anki v3 style):
 * 1. Due intraday learning/relearning cards first (interrupting everything else).
 * 2. Interleaved due review cards and daily-capped new cards (never repeating
 *    `lastCardId` back-to-back unless it is the only option).
 * 3. Waiting intraday learning cards (returns "waiting" with waitMs & withinLearnAhead).
 * 4. Done for today (returns "done" with nextDueAt and remainingNewBeyondCap).
 */
function selectNextCard(
    deckItems,
    storedCards,
    todayObj,
    now = Date.now(),
    userCfg = {},
    { lastCardId = null, pullLearnAhead = false } = {},
) {
    const cfg = { ...DEFAULT_SRS_CONFIG, ...userCfg };
    const summary = getDeckSummary(deckItems, storedCards, todayObj, now, cfg);

    const pickAvoidingRepeat = (list) => {
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        const nonRepeat = list.find((c) => c.id !== lastCardId);
        return nonRepeat || list[0];
    };

    // 1. Due intraday learning/relearning cards first
    if (summary.dueLearning.length > 0) {
        return {
            status: "card",
            card: pickAvoidingRepeat(summary.dueLearning),
            summary,
        };
    }

    // 2. Mix due reviews and daily new cards
    const hasReviews = summary.dueReview.length > 0;
    const hasNew = summary.newCards.length > 0;

    if (hasReviews && hasNew) {
        // Interleave proportionally: spread new cards across reviews smoothly
        const totalDone = summary.today.reviewsDone || 0;
        const ratio = Math.max(1, Math.round(summary.dueReview.length / summary.newCards.length));
        const preferNew = totalDone % (ratio + 1) === ratio;
        const primary = preferNew ? summary.newCards : summary.dueReview;
        const secondary = preferNew ? summary.dueReview : summary.newCards;
        const candidate = primary.find((c) => c.id !== lastCardId) ||
            secondary.find((c) => c.id !== lastCardId) ||
            primary[0];
        return {
            status: "card",
            card: candidate,
            summary,
        };
    }

    if (hasReviews) {
        return {
            status: "card",
            card: pickAvoidingRepeat(summary.dueReview),
            summary,
        };
    }

    if (hasNew) {
        return {
            status: "card",
            card: pickAvoidingRepeat(summary.newCards),
            summary,
        };
    }

    // 3. Waiting intraday learning/relearning cards
    if (summary.waitingLearning.length > 0) {
        const soonest = summary.waitingLearning[0];
        const waitMs = Math.max(0, (soonest.dueAt || 0) - now);
        const withinLearnAhead = waitMs <= cfg.learnAheadMs;
        if (pullLearnAhead && withinLearnAhead) {
            return {
                status: "card",
                card: pickAvoidingRepeat(summary.waitingLearning),
                pulledEarly: true,
                summary,
            };
        }
        return {
            status: "waiting",
            card: soonest,
            waitMs,
            withinLearnAhead,
            summary,
        };
    }

    // 4. All caught up!
    const nextReview = summary.futureReview[0] || null;
    const nextDueAt = nextReview
        ? getStudyDayStartMs(nextReview.dueDay, cfg.rolloverHour)
        : null;

    return {
        status: "done",
        nextDueAt,
        remainingNewBeyondCap: summary.remainingNewBeyondCap,
        summary,
    };
}

function isLeech(card, cfg = DEFAULT_SRS_CONFIG) {
    return (card?.lapses || 0) >= (cfg.leechThreshold || DEFAULT_SRS_CONFIG.leechThreshold);
}

export {
    MS_PER_MINUTE,
    MS_PER_DAY,
    RATINGS,
    DEFAULT_SRS_CONFIG,
    fnv1aHash,
    computeCardFingerprint,
    getStudyDay,
    getStudyDayStartMs,
    createNewCard,
    applyDeterministicFuzz,
    formatInterval,
    schedule,
    getRatingPreviews,
    resolveCardState,
    getEffectiveToday,
    getDeckSummary,
    selectNextCard,
    isLeech,
};
