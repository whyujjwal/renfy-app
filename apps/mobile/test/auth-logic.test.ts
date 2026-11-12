import assert from "node:assert/strict";
import { test } from "node:test";
import { afterSignUp, authProblem } from "../components/auth/logic.ts";

// What the server answers to a sign-up: the new user, and a session token unless the email must be confirmed first.
const waiting = { token: null, user: { id: "u1", email: "maya@example.com" } };
const signedIn = { token: "session-token", user: { id: "u1", email: "maya@example.com" } };

test("a sign-up that comes back without a session waits for the emailed link", () => {
	assert.equal(afterSignUp(waiting), "confirm");
	assert.equal(afterSignUp(null), "confirm");
	assert.equal(afterSignUp(undefined), "confirm");
});

test("a sign-up that comes back with a session goes straight in", () => {
	assert.equal(afterSignUp(signedIn), "in");
});

test("signing in before confirming says a fresh link is on its way", () => {
	assert.match(authProblem({ code: "EMAIL_NOT_VERIFIED", message: "Email not verified", status: 403 }, "fallback"), /fresh link/);
});

test("other problems keep the server's words, or the screen's own when there are none", () => {
	assert.equal(authProblem({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, "fallback"), "Invalid email or password");
	assert.equal(authProblem({}, "That email and password did not match."), "That email and password did not match.");
});
