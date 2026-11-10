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
