/** The log learning form: the pencil picture beside the title, the quick-picks kept. */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { EMPTY_LOG_DRAFT, LogFormBody } from "../components/log-dialog.tsx";

describe("the log learning form", () => {
	it("shows the pencil beside the title and keeps the test ids", () => {
		const html = renderToStaticMarkup(
			<LogFormBody draft={EMPTY_LOG_DRAFT} tracks={[]} error={null} busy={false} editing={false} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}} />,
		);
		assert.ok(html.includes("/gym/pencil.webp"));
		assert.ok(html.includes("Log learning"));
		for (const id of ["log-form", "log-save", "log-kind-read", "log-minutes-30"]) assert.ok(html.includes(`data-testid="${id}"`), id);
	});
});
