// Shared pure helpers for limiting and randomly shuffling questions
// in Focus mode and Flashcards (SRS) mode.

function parseQuestionLimit(rawValue, maxTotal) {
    const total = Math.max(0, Math.floor(Number(maxTotal) || 0));
    if (total === 0) return null;
    if (rawValue === null || rawValue === undefined || String(rawValue).trim() === "") {
        return null;
    }
    const parsed = Math.floor(Number(rawValue));
    if (!Number.isFinite(parsed)) {
        return null;
    }
    if (parsed <= 0) {
        return total > 1 ? 1 : null;
    }
    if (parsed >= total) {
        return null;
    }
    return parsed;
}

function sampleShuffledQuestions(items, limit, rng = Math.random) {
    const copy = Array.isArray(items) ? [...items] : [];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const resolved = parseQuestionLimit(limit, copy.length);
    if (resolved === null) return copy;
    return copy.slice(0, resolved);
}

function formatLimitBadge(limit, total) {
    const resolved = parseQuestionLimit(limit, total);
    if (resolved === null) {
        return total > 0 ? `Limit: All (${total})` : "Limit: All";
    }
    return `Limit: ${resolved} / ${total}`;
}

export {
    parseQuestionLimit,
    sampleShuffledQuestions,
    formatLimitBadge,
};
