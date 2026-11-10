/**
 * The quick search box (Renfy mind gym), server-rendered: groups, the active
 * row, the pictures, and the empty and loading states.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QuickSearchPanel } from "../components/quick-search.tsx";
import { actionForBinding, bindingForAction } from "../src/core/keyboard.ts";
import type { QuickItem } from "../src/core/quick-search.ts";

const items: QuickItem[] = [
	{ id: "go:/", group: "go", title: "Today", hint: "Your workout for today", href: "/" },
	{ id: "track:c-1", group: "track", title: "Linear Algebra", hint: "1 of 3", href: "/tracks/c-1", trackId: "c-1", unit: "section" },
	{ id: "track:c-2", group: "track", title: "DSA sheet", hint: "0 of 1", href: "/tracks/c-2", trackId: "c-2", unit: "problem" },
	{ id: "session:chat_p", group: "session", title: "Practice: LA 1.1", hint: "Practice session", href: "/chat/chat_p", practice: true },
];
const noop = () => {};
const render = (over: Partial<Parameters<typeof QuickSearchPanel>[0]> = {}) =>
	renderToStaticMarkup(<QuickSearchPanel query="" results={items} active={1} loading={false} onQuery={noop} onActive={noop} onPick={noop} {...over} />);

describe("quick search", () => {
	it("is a labelled dialog with a combobox and a listbox", () => {
		const html = render();
		assert.match(html, /role="dialog"[^>]*aria-label="Search or jump to"/);
		assert.match(html, /role="combobox"/);
		assert.match(html, /role="listbox"/);
	});

	it("lists results under their group headings, in order", () => {
		const html = render();
		const at = (text: string) => html.indexOf(text);
		assert.ok(at(">Go to<") > -1 && at(">Go to<") < at(">Tracks<") && at(">Tracks<") < at(">Sessions<"));
		assert.equal((html.match(/data-testid="quick-search-item"/g) ?? []).length, 4);
	});

	it("marks the active row for screen readers and points the input at it", () => {
		const html = render({ active: 1 });
		assert.match(html, /aria-activedescendant="quick-track:c-1"/);
		assert.match(html, /id="quick-track:c-1"[^>]*aria-selected="true"/);
		assert.match(html, /id="quick-go:\/"[^>]*aria-selected="false"/);
	});

	it("gives a track its object: a closed book, or the cube for a problem track", () => {
		const html = render();
		assert.match(html, /src="\/gym\/book-closed-[a-z]+\.webp"/);
		assert.match(html, /src="\/gym\/cube\.webp"/);
	});

	it("says so when nothing matches, quoting what was typed", () => {
		const html = render({ query: " zzz ", results: [] });
		assert.match(html, /data-testid="quick-search-empty"/);
		assert.match(html, /Nothing matches “zzz”/);
	});

	it("shows a loading line instead of an empty message while the list is on its way", () => {
		const html = render({ results: [], loading: true });
		assert.match(html, /Looking…/);
		assert.doesNotMatch(html, /quick-search-empty/);
	});

	it("is bound to Mod+J", () => {
		assert.equal(bindingForAction("quick-search"), "mod+j");
		assert.equal(actionForBinding("mod+j"), "quick-search");
	});
});
