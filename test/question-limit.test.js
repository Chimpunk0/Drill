import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
    formatLimitBadge,
    parseQuestionLimit,
    sampleShuffledQuestions,
} from "../src/ui/questionLimit.js";
import { loadSrsStore, saveSrsSubset } from "../src/srs/srsStore.js";

describe("question limit helpers (src/ui/questionLimit.js)", () => {
    it("parses and clamps limits cleanly relative to pool size", () => {
        assert.equal(parseQuestionLimit(null, 50), null);
        assert.equal(parseQuestionLimit("", 50), null);
        assert.equal(parseQuestionLimit(0, 50), 1);
        assert.equal(parseQuestionLimit(-5, 50), 1);
        assert.equal(parseQuestionLimit(50, 50), null);
        assert.equal(parseQuestionLimit(80, 50), null);
        assert.equal(parseQuestionLimit("12", 50), 12);
        assert.equal(parseQuestionLimit(12.9, 50), 12);
        assert.equal(parseQuestionLimit(1, 50), 1);
        assert.equal(parseQuestionLimit(1, 0), null);
    });

    it("randomly samples exact count of distinct items without mutating input", () => {
        const items = Array.from({ length: 20 }, (_, i) => ({ id: `q${i + 1}` }));
        const originalIds = items.map((x) => x.id);

        const sample = sampleShuffledQuestions(items, 7);
        assert.equal(sample.length, 7);
        assert.equal(new Set(sample.map((x) => x.id)).size, 7);
        assert.deepEqual(items.map((x) => x.id), originalIds);

        const all = sampleShuffledQuestions(items, null);
        assert.equal(all.length, 20);
        assert.equal(new Set(all.map((x) => x.id)).size, 20);
    });

    it("formats limit badge labels accurately", () => {
        assert.equal(formatLimitBadge(null, 205), "Limit: All (205)");
        assert.equal(formatLimitBadge(205, 205), "Limit: All (205)");
        assert.equal(formatLimitBadge(25, 205), "Limit: 25 / 205");
        assert.equal(formatLimitBadge(null, 0), "Limit: All");
    });
});

describe("SRS subset persistence (src/srs/srsStore.js)", () => {
    let storageMap;

    beforeEach(() => {
        storageMap = new Map();
        globalThis.window = globalThis;
        globalThis.QUIZ_SET_ID = "limit_test_set";
        globalThis.QUIZ_STORAGE_KEY = "limit_test_key";
        globalThis.localStorage = {
            getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
            setItem: (k, v) => storageMap.set(k, String(v)),
            removeItem: (k) => storageMap.delete(k),
        };
    });

    it("persists and clears a shuffled card subset independently of card SRS state", () => {
        const subset = {
            limit: 5,
            cardIds: ["q2", "q7", "q1", "q9", "q4"],
            sectionKey: "sec_1|sec_2",
            newDoneAtShuffle: 12,
            shuffleDay: 20614,
        };
        saveSrsSubset(subset);
        const loaded = loadSrsStore();
        assert.deepEqual(loaded.subset, subset);

        saveSrsSubset(null);
        assert.equal(loadSrsStore().subset, null);
    });
});
