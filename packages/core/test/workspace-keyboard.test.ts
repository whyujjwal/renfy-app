import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	bindingProblem,
	cleanKeymap,
	effectiveBindings,
	eventBinding,
	formatBinding,
	KEYBOARD_ACTIONS,
	normalizeBinding,
	actionFor,
	type KeyLike,
} from "../src/keyboard.ts";

const ev = (init: Partial<KeyLike> & { key: string }) => ({ metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...init }) as KeyLike;

describe("keyboard registry", () => {
	it("gives every action a unique, valid default", () => {
		const seen = new Set<string>();
		for (const a of KEYBOARD_ACTIONS) {
			assert.equal(normalizeBinding(a.binding), a.binding, `${a.id} default is normalised`);
			assert.ok(!seen.has(a.binding), `${a.id} default is unique`);
			seen.add(a.binding);
		}
	});

	it("uses Mod+J for search or jump to", () => {
		assert.equal(effectiveBindings({})["quick-search"], "mod+j");
		assert.equal(actionFor("mod+j", {}), "quick-search");
	});

	it("reads an event as a normalised binding, with Ctrl and Cmd both as mod", () => {
		assert.equal(eventBinding(ev({ key: "K", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })), "mod+k");
		assert.equal(eventBinding(ev({ key: "f", metaKey: true, ctrlKey: false, altKey: false, shiftKey: true })), "mod+shift+f");
		assert.equal(eventBinding(ev({ key: "?", shiftKey: true, ctrlKey: false, metaKey: false, altKey: false })), "?");
		assert.equal(eventBinding(ev({ key: "F2", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })), "f2");
	});

	it("falls back to the physical key for a non-ASCII layout character", () => {
		assert.equal(eventBinding(ev({ key: "л", code: "KeyK", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })), "mod+k");
		assert.equal(eventBinding(ev({ key: "б", code: "Comma", metaKey: true, ctrlKey: false, altKey: false, shiftKey: false })), "mod+,");
	});

	it("normalises typed bindings", () => {
		assert.equal(normalizeBinding("Shift+Ctrl+F"), "mod+shift+f");
		assert.equal(normalizeBinding("cmd+alt+j"), "mod+alt+j");
		assert.equal(normalizeBinding(" F2 "), "f2");
		assert.equal(normalizeBinding("mod+"), null);
		assert.equal(normalizeBinding(""), null);
		assert.equal(normalizeBinding("mod+shift"), null);
	});

	it("refuses a binding that would break typing or the browser", () => {
		assert.match(bindingProblem("q", {}, "find") ?? "", /Ctrl|Cmd|Alt/);
		assert.match(bindingProblem("mod+c", {}, "find") ?? "", /copy|reserved|already/i);
		assert.match(bindingProblem("tab", {}, "find") ?? "", /Tab/);
		assert.match(bindingProblem("escape", {}, "find") ?? "", /Esc/);
		assert.equal(bindingProblem("alt+q", {}, "find"), null);
		assert.equal(bindingProblem("f5", {}, "find"), null);
	});

	it("refuses a binding another action already uses, and names that action", () => {
		const msg = bindingProblem("mod+b", {}, "find");
		assert.match(msg ?? "", /Toggle the sidebar/i);
		assert.equal(bindingProblem("mod+b", {}, "toggle-sidebar"), null, "its own binding is fine");
	});

	it("applies overrides over the defaults", () => {
		const b = effectiveBindings({ find: "alt+f" });
		assert.equal(b.find, "alt+f");
		assert.equal(actionFor("alt+f", { find: "alt+f" }), "find");
		assert.equal(actionFor("mod+f", { find: "alt+f" }), undefined);
	});

	it("cleans a saved map: unknown actions and bad bindings are dropped, conflicts are refused", () => {
		const ok = cleanKeymap({ find: "Alt+F", nonsense: "mod+x" });
		assert.equal(ok.ok, true);
		if (ok.ok) assert.deepEqual(ok.overrides, { find: "alt+f" });
		const bad = cleanKeymap({ find: "mod+b" });
		assert.equal(bad.ok, false);
		const dup = cleanKeymap({ find: "alt+z", "cheat-sheet": "alt+z" });
		assert.equal(dup.ok, false);
		const same = cleanKeymap({ "toggle-sidebar": "mod+b" });
		assert.deepEqual(same.ok && same.overrides, {}, "an override equal to the default is not stored");
	});

	it("formats a binding for a Mac and for other keyboards", () => {
		assert.equal(formatBinding("mod+shift+f", true), "⌘⇧F");
		assert.equal(formatBinding("mod+shift+f", false), "Ctrl+Shift+F");
		assert.equal(formatBinding("?", false), "?");
		assert.equal(formatBinding("f2", true), "F2");
	});
});
