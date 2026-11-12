import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	BUILT_IN_PLUGINS,
	CodeRun,
	codeFence,
	codeSubmissionText,
	decodedSize,
	describeRun,
	isPng,
	isRunnableLanguage,
	MAX_DRAWING_BYTES,
	TurnImage,
} from "../src/plugins.ts";

// A real 1x1 PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("the built-in plugins", () => {
	it("lists the four, each with a plain name and summary", () => {
		assert.deepEqual(BUILT_IN_PLUGINS.map((p) => p.id), ["flashcards", "coding-questions", "drawing-pad", "rich-code-blocks"]);
		for (const p of BUILT_IN_PLUGINS) {
			assert.ok(p.name.length > 0 && p.summary.length > 0);
			assert.ok(!/[!]|course/i.test(p.summary), "no exclamation marks and no 'course'");
		}
	});
});

describe("drawings", () => {
	it("accepts a real PNG and measures it", () => {
		assert.equal(isPng(PNG), true);
		assert.equal(decodedSize(PNG), 70);
		assert.equal(TurnImage.safeParse({ mediaType: "image/png", data: PNG }).success, true);
	});
	it("refuses bytes that are not a PNG, even with the right label", () => {
		const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]).toString("base64");
		assert.equal(isPng(jpeg), false);
		assert.equal(isPng("not base64 at all!!"), false);
		assert.equal(isPng(""), false);
	});
	it("refuses another media type and text that is not base64", () => {
		assert.equal(TurnImage.safeParse({ mediaType: "image/svg+xml", data: PNG }).success, false);
		assert.equal(TurnImage.safeParse({ mediaType: "image/png", data: "<svg onload=x>" }).success, false);
	});
	it("refuses an image over the size cap", () => {
		const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(MAX_DRAWING_BYTES + 10)]).toString("base64");
		assert.equal(decodedSize(big) > MAX_DRAWING_BYTES, true);
		assert.equal(isPng(big), false);
	});
});

describe("code runs", () => {
	it("reads a run and clips nothing it should keep", () => {
		const run = CodeRun.parse({ status: "failed", summary: "1 of 3 tests failed", output: "expected 9, got 6" });
		assert.equal(run.status, "failed");
	});
	it("refuses a run with an unknown status or a huge output", () => {
		assert.equal(CodeRun.safeParse({ status: "great", summary: "x", output: "" }).success, false);
		assert.equal(CodeRun.safeParse({ status: "passed", summary: "x", output: "y".repeat(5000) }).success, false);
	});
	it("says plainly that the learner's browser ran it and the server did not check", () => {
		const text = describeRun({ status: "passed", summary: "3 of 3 tests passed", output: "" });
		assert.match(text, /learner's own browser/);
		assert.match(text, /not proof/i);
		assert.match(text, /3 of 3 tests passed/);
		assert.match(describeRun({ status: "error", summary: "The tests could not run", output: "SyntaxError" }), /could not run/i);
		assert.match(describeRun(null), /no tests were run/i);
	});
	it("runs JavaScript in the browser and nothing else", () => {
		assert.equal(isRunnableLanguage("javascript"), true);
		assert.equal(isRunnableLanguage("JS"), true);
		assert.equal(isRunnableLanguage(" JavaScript "), true);
		assert.equal(isRunnableLanguage("python"), false);
		assert.equal(isRunnableLanguage("typescript"), false);
	});
});

describe("showing code to the tutor", () => {
	it("uses a fence longer than any run of backticks in the code", () => {
		assert.equal(codeFence("let a = 1;"), "```");
		assert.equal(codeFence("x = '```'"), "````");
		assert.equal(codeFence("`````"), "``````");
	});
	it("builds the submission the tutor reads: code, thinking and the run", () => {
		const text = codeSubmissionText({ language: "python", code: "print('hi')", thinking: "I used print", run: { status: "passed", summary: "ok", output: "hi" } });
		assert.match(text, /```python\nprint\('hi'\)\n```/);
		assert.match(text, /I used print/);
		assert.match(text, /learner's own browser/);
		const bare = codeSubmissionText({ language: "c", code: "int x;", run: null });
		assert.doesNotMatch(bare, /thinking/i);
		assert.match(bare, /no tests were run/i);
	});
});
