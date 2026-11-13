import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fuzzyScore } from "../src/fuzzy.ts";
import { buildQuickIndex, groupQuick, searchQuick } from "../src/quick-search.ts";
import { findAcrossSegments, findTextMatches, stepMatch } from "../src/session-find.ts";
import { DICTATION_LANGUAGES, deepgramListenUrl, isDictationLanguage, joinDictation } from "../src/dictation.ts";

const index = buildQuickIndex({
	tracks: [
		{ id: "t1", title: "Linear algebra", done: 3, total: 12, unit: "section", archived: false },
		{ id: "t2", title: "Old probability notes", done: 12, total: 12, unit: "section", archived: true },
		{ id: "t3", title: "Interview problems", done: 0, total: 40, unit: "problem", archived: false },
	],
	sessions: [
		{ id: "c1", title: "Eigenvectors, again", agent: "teacher", updatedAt: "2026-11-10T10:00:00Z" },
		{ id: "c2", title: "Matrix drills", agent: "practitioner", updatedAt: "2026-11-11T10:00:00Z" },
	],
});

describe("fuzzy", () => {
	it("needs every word to match something, and ranks exact over prefix over inside", () => {
		assert.equal(fuzzyScore("zzz", "Linear algebra"), null);
		assert.ok(fuzzyScore("lin alg", "Linear algebra")! > 0);
		assert.ok(fuzzyScore("notes", "notes")! > fuzzyScore("notes", "notes of mine")!);
		assert.ok(fuzzyScore("notes", "notes of mine")! > fuzzyScore("notes", "my notes")!);
		assert.equal(fuzzyScore("", "anything"), 0);
	});
});

describe("search or jump to", () => {
	it("indexes pages, things to start, active tracks and sessions, newest first", () => {
		const ids = index.map((i) => i.id);
		assert.ok(ids.includes("go:/tracks"));
		assert.ok(ids.includes("go:/graph"));
		assert.ok(ids.includes("go:/profile"));
		assert.ok(ids.includes("go:/settings"));
		assert.ok(ids.includes("track:t1"));
		assert.ok(!ids.includes("track:t2"), "an archived track is not offered");
		assert.deepEqual(ids.filter((i) => i.startsWith("session:")), ["session:c2", "session:c1"]);
	});

	it("offers no hidden page: Today, Recall, Cards, Notebook, Progress or the week in review", () => {
		for (const href of ["/today", "/recall", "/cards", "/notebook", "/progress", "/week"]) {
			assert.ok(!index.some((i) => i.href === href), `${href} is not offered`);
		}
		assert.equal(index.find((i) => i.action === "new-session")!.href, "/tracks");
	});

	it("opens a session at its chat page and a track at its track page", () => {
		assert.equal(index.find((i) => i.id === "session:c1")!.href, "/chat/c1");
		assert.equal(index.find((i) => i.id === "track:t1")!.href, "/tracks/t1");
	});

	it("says what a session is, in plain words", () => {
		assert.equal(index.find((i) => i.id === "session:c2")!.hint, "Practice session");
		assert.equal(index.find((i) => i.id === "session:c1")!.hint, "Lesson");
	});

	it("with nothing typed, shows pages, tracks and the latest sessions", () => {
		const r = searchQuick(index, "");
		assert.ok(r.some((i) => i.group === "go"));
		assert.ok(r.some((i) => i.group === "track"));
		assert.ok(r.some((i) => i.group === "session"));
	});

	it("finds by a word in a title", () => {
		assert.deepEqual(searchQuick(index, "eigen").map((i) => i.id), ["session:c1"]);
		assert.equal(searchQuick(index, "linear")[0]!.id, "track:t1");
		assert.equal(searchQuick(index, "settings")[0]!.id, "go:/settings");
	});

	it("finds nothing for nonsense", () => {
		assert.deepEqual(searchQuick(index, "qqqzzz"), []);
	});

	it("groups in a fixed order", () => {
		const groups = groupQuick(searchQuick(index, "")).map((g) => g.group);
		assert.deepEqual(groups, [...groups].sort((a, b) => ["go", "do", "track", "session"].indexOf(a) - ["go", "do", "track", "session"].indexOf(b)));
	});

	it("does not use the word course", () => {
		assert.ok(!index.some((i) => /course/i.test(i.title + i.hint)));
	});
});

describe("find in session", () => {
	it("finds every match, ignoring case, as literal text", () => {
		assert.deepEqual(findTextMatches("Matrix and matrix. MATRIX?", "matrix").map((m) => m.start), [0, 11, 19]);
		assert.deepEqual(findTextMatches("a (b) c", "(b)"), [{ start: 2, end: 5 }]);
		assert.deepEqual(findTextMatches("anything", ""), []);
	});

	it("treats any run of spaces or line breaks as one space, and ignores a search that is only spaces", () => {
		// A paragraph's text often breaks across lines in the page's markup.
		assert.deepEqual(findTextMatches("keeps the\n  binding itself", "the binding"), [{ start: 6, end: 19 }]);
		assert.deepEqual(findTextMatches("a  b", "a b"), [{ start: 0, end: 4 }]);
		assert.deepEqual(findTextMatches("one two three", "   "), []);
	});

	it("finds a phrase that runs across pieces of text, such as bold or code inside a sentence", () => {
		// "It keeps **the binding itself**. Two functions" is three pieces of text on the page.
		const pieces = ["It keeps ", "the binding itself", ". Two functions"];
		assert.deepEqual(findAcrossSegments(pieces, "keeps the binding"), [{ start: { segment: 0, offset: 3 }, end: { segment: 1, offset: 11 } }]);
		// A match inside one piece, and one that ends exactly where a piece ends.
		assert.deepEqual(findAcrossSegments(pieces, "binding"), [{ start: { segment: 1, offset: 4 }, end: { segment: 1, offset: 11 } }]);
		assert.deepEqual(findAcrossSegments(pieces, "itself"), [{ start: { segment: 1, offset: 12 }, end: { segment: 1, offset: 18 } }]);
		// One that starts exactly where a piece starts, and runs over all three.
		assert.deepEqual(findAcrossSegments(pieces, "the binding itself. two"), [{ start: { segment: 1, offset: 0 }, end: { segment: 2, offset: 5 } }]);
		assert.deepEqual(findAcrossSegments(["It ", "", "keeps"], "it keeps"), [{ start: { segment: 0, offset: 0 }, end: { segment: 2, offset: 5 } }]);
		assert.deepEqual(findAcrossSegments(pieces, "zebra"), []);
		assert.deepEqual(findAcrossSegments([], "anything"), []);
	});

	it("steps to the next and previous match, wrapping", () => {
		assert.equal(stepMatch(2, 3, 1), 0);
		assert.equal(stepMatch(0, 3, -1), 2);
		assert.equal(stepMatch(-1, 3, 1), 0);
		assert.equal(stepMatch(0, 0, 1), -1);
	});
});

describe("dictation", () => {
	it("lists languages and knows a good code", () => {
		assert.ok(DICTATION_LANGUAGES.some((l) => l.code === "en-GB"));
		assert.equal(isDictationLanguage("en"), true);
		assert.equal(isDictationLanguage("klingon"), false);
	});

	it("builds the streaming address", () => {
		const url = deepgramListenUrl("en-GB");
		assert.match(url, /^wss:\/\/api\.deepgram\.com\/v1\/listen\?/);
		assert.match(url, /model=nova-3/);
		assert.match(url, /language=en-GB/);
	});

	it("joins spoken text onto what is already written", () => {
		assert.equal(joinDictation("", "hello"), "hello");
		assert.equal(joinDictation("so far ", "next"), "so far next");
	});
});
