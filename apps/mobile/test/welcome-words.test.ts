import assert from "node:assert/strict";
import { test } from "node:test";
import { shelfSize, welcomeTitle } from "../components/welcome/words.ts";

test("welcome title and shelf size read plainly", () => {
	assert.equal(welcomeTitle(""), "Welcome to Renfy");
	assert.equal(welcomeTitle("Ana"), "Welcome, Ana");
	assert.equal(shelfSize({ sections: 16, hours: 6 }), "16 sections, about 6 hours of material");
	assert.equal(shelfSize({ sections: 30, hours: 15, unit: "problem" }), "30 problems, about 15 hours");
	assert.equal(shelfSize({ sections: 1, hours: 1, unit: "problem" }), "1 problem, about 1 hour");
});
