/**
 * The import page (Renfy practice tracks): the live preview of a pasted
 * list and its empty states. Pure body rendered with SSR, same classic-JSX
 * shim as render-courses.test.tsx.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TrackImportBody } from "../components/track-import.tsx";

const noop = () => {};

function render(over: Partial<Parameters<typeof TrackImportBody>[0]> = {}) {
	return renderToStaticMarkup(
		<TrackImportBody text="" name="" kind="problem" busy={false} error={null} onText={noop} onName={noop} onKind={noop} onCreate={noop} {...over} />,
	);
}

const LIST = [
	"# Arrays",
	"- [x] Two Sum - Easy",
	"- [Valid Anagram](https://leetcode.com/problems/valid-anagram/) Medium",
	"# Graphs",
	"- https://leetcode.com/problems/number-of-islands/",
].join("\n");

describe("import page", () => {
	it("explains itself and asks for a list before there is one", () => {
		const html = render();
		assert.match(html, /Import a list/);
		assert.match(html, /\/gym\/cube\.webp/);
		assert.match(html, /<textarea/);
		assert.match(html, /placeholder="# Arrays/);
		assert.match(html, /Problems to solve/);
		assert.match(html, /Things to study/);
		assert.match(html, /Your list will show up here/);
		assert.match(html, /<button[^>]*disabled[^>]*>Create track<\/button>|<button[^>]*>Create track<\/button>/);
	});

	it("previews the units, items, difficulty and link hosts of a pasted list", () => {
		const html = render({ text: LIST, name: "Arrays and graphs" });
		assert.match(html, /2 units, 3 items, 1 already done/);
		assert.match(html, /Arrays/);
		assert.match(html, /Two Sum/);
		assert.match(html, /Easy/);
		assert.match(html, /Medium/);
		assert.match(html, /Number Of Islands/);
		assert.match(html, /leetcode\.com/);
		assert.match(html, /value="Arrays and graphs"/);
		assert.doesNotMatch(html, /Your list will show up here/);
	});

	it("only talks about difficulty when the items are problems", () => {
		const html = render({ text: LIST, kind: "lesson" });
		assert.doesNotMatch(html, /data-testid="preview-difficulty"/);
	});

	it("uses the singular for one unit and one item, and leaves out 'already done' at zero", () => {
		const html = render({ text: "Two Sum" });
		assert.match(html, /1 unit, 1 item\b(?!,)/);
		assert.doesNotMatch(html, /already done/);
	});

	it("says plainly when it finds nothing", () => {
		const html = render({ text: "---\n123" });
		assert.match(html, /Renfy found nothing to import\. Paste one item per line\./);
		assert.match(html, /<button[^>]*disabled=""[^>]*>Create track<\/button>/);
	});

	it("shows a failed create in plain words", () => {
		const html = render({ text: LIST, error: "That list is too long. The most Renfy can read is 200 KB." });
		assert.match(html, /role="alert"[^>]*>That list is too long/);
	});

	it("keeps lesson titles whole in the preview", () => {
		const html = render({ text: "Hard Drives and Storage\nAlgorithms - Hard", kind: "lesson", name: "Computers" });
		assert.match(html, /Hard Drives and Storage/);
		assert.match(html, /Algorithms - Hard/);
	});

	it("tells the learner why Create track is off when the name is empty", () => {
		assert.match(render({ text: LIST, name: "" }), /Give your track a name\./);
		assert.doesNotMatch(render({ text: LIST, name: "Arrays" }), /Give your track a name/);
		assert.doesNotMatch(render({ text: "", name: "" }), /Give your track a name/);
	});

	it("says plainly when the list is over 200 KB, and never truncates it with maxLength", () => {
		const big = "Problem\n".repeat(30_000);
		assert.ok(Buffer.byteLength(big, "utf-8") > 200 * 1024);
		const html = render({ text: big, name: "Big" });
		assert.match(html, /That list is too long\. The most Renfy can read is 200 KB\./);
		assert.match(html, /<button[^>]*disabled=""[^>]*>Create track<\/button>/);
		assert.doesNotMatch(html, /<textarea[^>]*maxLength/i);
		// Counted in bytes: 70,000 two-byte characters is over, though only 70,000 characters long.
		const wide = "é".repeat(110_000);
		assert.ok(wide.length < 200 * 1024);
		assert.match(render({ text: wide, name: "Wide" }), /too long/);
		assert.doesNotMatch(render({ text: LIST, name: "Small" }), /too long/);
	});
});
