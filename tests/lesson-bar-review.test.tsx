import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LessonBarView } from "../components/lesson-bar.tsx";
import type { LessonLink } from "../src/core/index.ts";

const review: LessonLink = {
	track: { id: "d2l", title: "Dive into Deep Learning", unit: "section" },
	section: { id: "2.1", label: "Section 2.1: Data Manipulation", title: "Data Manipulation", done: true, kind: "lesson" },
	role: "review",
	workout: null,
	next: null,
};
const render = (props: Parameters<typeof LessonBarView>[0]) => renderToStaticMarkup(<LessonBarView {...props} />);

describe("a review's bar", () => {
	it("offers Finish review until there is a result", () => {
		const html = render({ link: review });
		assert.match(html, /data-testid="lesson-finish-review"[^>]*>(<svg[^>]*>.*?<\/svg>)Finish review<\/button>/);
		assert.doesNotMatch(render({ link: review, reviewResult: null }), /Checking how it went/);
	});
	it("says it is checking while the helper judges", () => {
		const html = render({ link: review, judging: true });
		assert.match(html, /Checking how it went…/);
		assert.doesNotMatch(html, /lesson-finish-review/);
	});
	it("shows the verdict and note, with no button, once it has one", () => {
		const html = render({ link: review, reviewResult: { verdict: "shaky", note: "Needed two hints." } });
		assert.match(html, /Shaky\. Needed two hints\./);
		assert.doesNotMatch(html, /lesson-finish-review|lesson-finish-set/);
	});
	it("shows just the note when the review closed ungraded", () => {
		const html = render({ link: review, reviewResult: { verdict: null, note: "Closed without a result." } });
		assert.match(html, /Closed without a result\./);
		assert.doesNotMatch(html, /lesson-finish-review/);
	});
});
