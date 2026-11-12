import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "@renfy/client";
import { problemOf } from "../components/common/problem.ts";
import { SIDE_EMPTY, SIDE_FAILURE, SIDE_INTRO, askLabel, canAsk, sideProblem } from "../components/chat/side-question.ts";

test("Ask needs words and no question already on its way", () => {
	assert.equal(canAsk("", false), false);
	assert.equal(canAsk("   ", false), false);
	assert.equal(canAsk("What does this mean?", false), true);
	assert.equal(canAsk("What does this mean?", true), false);
});

test("the button says what is happening", () => {
	assert.equal(askLabel(false), "Ask");
	assert.equal(askLabel(true), "Asking");
});

test("the sheet says what a side question is and what an empty list means", () => {
	assert.match(SIDE_INTRO, /does not change the lesson/);
	assert.match(SIDE_EMPTY, /Nothing asked yet/);
});

test("a used-up month shows the calm notice, any other failure shows one plain line", () => {
	const notice = { title: "Tutoring is paused", body: "Comes back on 1 December.", ask: null };
	const calm = sideProblem(new ApiError("Over budget", 402, "budget", notice as never));
	assert.deepEqual(calm.notice, notice);
	assert.equal(sideProblem(new ApiError("The tutor is busy.", 503)).message, "The tutor is busy.");
	assert.equal(sideProblem(new Error("offline")).message, SIDE_FAILURE);
	assert.equal(problemOf(new Error("x"), "fallback").message, "fallback");
});
