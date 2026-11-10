import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SureAsk } from "../components/sure-ask.tsx";

/** Finds the element with this test id in the (hookless) component's tree. */
function find(node: unknown, id: string): { props: Record<string, unknown> } | null {
	if (!node || typeof node !== "object") return null;
	const el = node as { props?: Record<string, unknown> };
	if (el.props?.["data-testid"] === id) return el as { props: Record<string, unknown> };
	const kids = el.props?.children;
	for (const k of Array.isArray(kids) ? kids.flat(Infinity) : [kids]) {
		const hit = find(k, id);
		if (hit) return hit;
	}
	return null;
}

describe("SureAsk", () => {
	it("asks the question with three answers and a skip", () => {
		const html = renderToStaticMarkup(<SureAsk title="Section 2.1" onPick={() => {}} onCancel={() => {}} />);
		assert.match(html, /How sure are you that you still have this\?/);
		for (const id of ["sure-1", "sure-2", "sure-3", "sure-skip"]) assert.match(html, new RegExp(`data-testid="${id}"`));
	});
	it("reports the pick, and null for skip", () => {
		const picks: unknown[] = [];
		const tree = SureAsk({ title: "x", onPick: (s) => picks.push(s), onCancel: () => {} });
		(find(tree, "sure-3")!.props.onClick as () => void)();
		(find(tree, "sure-skip")!.props.onClick as () => void)();
		assert.deepEqual(picks, [3, null]);
	});
});
