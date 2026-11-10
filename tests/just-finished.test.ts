/** The finish flag the Today rack reads once (Renfy coach). */
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { markJustFinished, setKeyAt, takeJustFinished } from "../components/gym/just-finished.ts";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "sessionStorage", {
	configurable: true,
	value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
});

describe("the finish flag", () => {
	beforeEach(() => store.clear());

	it("maps a place in the workout to its set", () => {
		assert.deepEqual([0, 1, 2, 3, -1].map(setKeyAt), ["warmup", "main", "cooldown", null, null]);
	});
	it("is read once and cleared, so a normal visit shows nothing", () => {
		markJustFinished("main");
		assert.equal(takeJustFinished(), "main");
		assert.equal(takeJustFinished(), null);
	});
	it("does nothing with no set, and ignores a value it does not know", () => {
		markJustFinished(null);
		assert.equal(takeJustFinished(), null);
		store.set("renfy:just-finished", "elsewhere");
		assert.equal(takeJustFinished(), null);
		assert.equal(store.size, 0);
	});
});

import { claimPops } from "../components/gym/pop.ts";

describe("the pop plays once per arrival", () => {
	it("claims a slot's pop the first time only, so a rebuild shows an ordinary done piece", () => {
		const spent = new Set<number>();
		const slots = [{}, { pop: true }, {}];
		assert.deepEqual(claimPops(slots, spent), [1]);
		assert.deepEqual(claimPops(slots, spent), []);
		assert.deepEqual(claimPops(slots, spent), []);
	});
	it("claims nothing when no slot asks, and a later slot that asks still pops", () => {
		const spent = new Set<number>();
		assert.deepEqual(claimPops([{}, {}], spent), []);
		assert.deepEqual(claimPops([{}, { pop: true }], spent), [1]);
		assert.deepEqual(claimPops([{ pop: true }, { pop: true }], spent), [0]);
	});
});
