import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    evaluateClozeBlankAnswer,
    evaluateWordOrderAnswer,
    formatWordOrderSentence,
    normalizeClozeAnswer,
} from "../src/quiz/quiz.js";

describe("normalizeClozeAnswer", () => {
    it("normalizes case, whitespace, curly apostrophes, and trailing question marks in flexible mode", () => {
        assert.equal(
            normalizeClozeAnswer("  Would you like some more coffee?  "),
            "would you like some more coffee",
        );
        assert.equal(
            normalizeClozeAnswer("She is at work, isn’t she?"),
            "she is at work, isn't she",
        );
    });

    it("preserves punctuation in strict mode", () => {
        assert.equal(normalizeClozeAnswer("DO?", "strict"), "do?");
        assert.equal(normalizeClozeAnswer("DO", "strict"), "do");
    });
});

describe("evaluateClozeBlankAnswer", () => {
    it("marks empty answers as unanswered and incorrect", () => {
        assert.deepEqual(evaluateClozeBlankAnswer("   ", ["for"]), {
            answered: false,
            isCorrect: false,
        });
    });

    it("accepts alternative spellings and variants", () => {
        assert.deepEqual(
            evaluateClozeBlankAnswer("fulfill", ["fulfil", "fulfill", "meet"]),
            { answered: true, isCorrect: true },
        );
        assert.deepEqual(
            evaluateClozeBlankAnswer("Can't be stored", [
                "cannot be stored",
                "can't be stored",
            ]),
            { answered: true, isCorrect: true },
        );
    });

    it("tolerates trailing punctuation on sentence rewrites", () => {
        assert.deepEqual(
            evaluateClozeBlankAnswer("Would you like some more coffee?", [
                "Would you like some more coffee",
            ]),
            { answered: true, isCorrect: true },
        );
    });

    it("rejects wrong answers", () => {
        assert.deepEqual(evaluateClozeBlankAnswer("coope", ["cope"]), {
            answered: true,
            isCorrect: false,
        });
    });
});

describe("evaluateWordOrderAnswer", () => {
    it("marks exact token order as correct with all tile results true", () => {
        const expected = ["WHO", "OWNS", "THE", "NETWORK", "?"];
        assert.deepEqual(
            evaluateWordOrderAnswer(
                ["WHO", "OWNS", "THE", "NETWORK", "?"],
                expected,
            ),
            {
                answered: true,
                isCorrect: true,
                tileResults: [true, true, true, true, true],
            },
        );
    });

    it("reports per-tile accuracy for partially ordered sentences", () => {
        const expected = ["HOW", "LONG", "IS", "THE", "LEASE", "?"];
        assert.deepEqual(
            evaluateWordOrderAnswer(
                ["HOW", "LONG", "THE", "IS", "LEASE", "?"],
                expected,
            ),
            {
                answered: true,
                isCorrect: false,
                tileResults: [true, true, false, false, true, true],
            },
        );
    });

    it("handles empty tray as unanswered", () => {
        assert.deepEqual(
            evaluateWordOrderAnswer([], ["WHO", "OWNS", "THE", "NETWORK", "?"]),
            {
                answered: false,
                isCorrect: false,
                tileResults: [],
            },
        );
    });
});

describe("formatWordOrderSentence", () => {
    it("joins tokens without a space before trailing punctuation", () => {
        assert.equal(
            formatWordOrderSentence(["WHO", "OWNS", "THE", "NETWORK", "?"]),
            "WHO OWNS THE NETWORK?",
        );
    });
});
