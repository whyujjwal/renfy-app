/** People (owner): the public profile line and its action, drawn on the server. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { profileLine, profileAction } from "../components/settings/people-section.tsx";

describe("People: public profile", () => {
	it("says on or off and offers the opposite action", () => {
		assert.equal(profileLine({ profileBlocked: false }), "Public profile: on");
		assert.equal(profileLine({ profileBlocked: true }), "Public profile: off");
		assert.equal(profileAction({ profileBlocked: false }), "Switch off public profile");
		assert.equal(profileAction({ profileBlocked: true }), "Allow public profile");
	});
});

describe("People: invite requests", () => {
	it("shows a quiet count only when requests are waiting", async () => {
		const { requestsLabel } = await import("../components/settings/people-section.tsx");
		assert.equal(requestsLabel(0), "Requests to join");
		assert.equal(requestsLabel(3), "Requests to join (3)");
	});

	it("draws each request as plain text with Make invite and Dismiss", async () => {
		const { renderToStaticMarkup } = await import("react-dom/server");
		const { createElement } = await import("react");
		const { RequestList } = await import("../components/settings/people-section.tsx");
		const html = renderToStaticMarkup(createElement(RequestList, { busy: false, onInvite() {}, onDismiss() {}, requests: [{ id: "a1", email: "kim@example.test", note: "<img src=x onerror=1>", createdAt: "2026-11-10T10:00:00.000Z" }] }));
		assert.match(html, /kim@example\.test/);
		assert.match(html, /&lt;img src=x/);
		assert.doesNotMatch(html, /<img src=x/);
		assert.match(html, /Make invite/);
		assert.match(html, /Dismiss/);
	});
});
