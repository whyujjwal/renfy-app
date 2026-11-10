/**
 * The "Set complete" dialog's manners (Renfy coach): role and label, focus to
 * the main button and back, Escape and a click outside close it, Tab stays
 * inside, and the page behind does not scroll.
 */
import React, { act } from "react";
(globalThis as Record<string, unknown>).React = React;
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { createRoot, type Root } from "react-dom/client";
import { parseHTML } from "linkedom";
import { SetCompleteDialog } from "../components/set-complete.tsx";
import { lastSevenDays } from "../src/core/study.ts";

const dom = parseHTML("<html><body></body></html>");
// "Reduce motion" is on, so the 3D scene is never loaded: the picture with the tick stays.
Object.assign(dom.window, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
Object.assign(globalThis, { window: dom.window, document: dom.document, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
Object.assign(globalThis, { requestAnimationFrame: (f: () => void) => setTimeout(f, 0), cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id) });
let focused: Element | undefined;
dom.window.HTMLElement.prototype.focus = function () { focused = this; };
Object.defineProperty(document, "activeElement", { configurable: true, get: () => focused ?? document.body });

let root: Root | undefined, host: HTMLDivElement, opener: HTMLButtonElement, closed = 0, main = 0;
const week = lastSevenDays(new Set(["2026-11-10"]), "2026-11-10");

async function open() {
	closed = 0; main = 0; focused = undefined;
	host = document.createElement("div");
	opener = document.createElement("button");
	document.body.append(host, opener);
	opener.focus();
	root = createRoot(host);
	await act(async () => {
		root!.render(
			<SetCompleteDialog
				facts={{ role: "lesson", problem: false, label: "Section 4.1: Softmax Regression", today: "2026-11-10", workoutDone: false }}
				week={week}
				streak="1 day in a row. Your longest is 1."
				next="practise"
				onMain={() => { main++; }}
				onClose={() => { closed++; }}
			/>,
		);
	});
}
afterEach(async () => {
	await act(async () => { root?.unmount(); });
	root = undefined;
	host?.remove();
	opener?.remove();
});
const press = async (key: string, shiftKey = false) => {
	const e = new dom.window.Event("keydown", { bubbles: true, cancelable: true });
	Object.defineProperty(e, "key", { value: key });
	Object.defineProperty(e, "shiftKey", { value: shiftKey });
	await act(async () => { dom.window.dispatchEvent(e); });
	return e;
};

it("is a modal dialog labelled by its title", async () => {
	await open();
	const dialog = document.querySelector('[role="dialog"]')!;
	assert.ok(dialog);
	assert.equal(dialog.getAttribute("aria-modal"), "true");
	const label = document.getElementById(dialog.getAttribute("aria-labelledby")!)!;
	assert.equal(label.textContent, "Set complete");
});

it("moves focus to the main button, and back to where it was on close", async () => {
	await open();
	assert.equal(focused, document.querySelector('[data-testid="set-complete-main"]'));
	await act(async () => { root!.unmount(); });
	assert.equal(focused, opener);
	root = undefined;
});

it("closes with Escape, with Keep going here, and with a click outside, and the main button does its own job", async () => {
	await open();
	await press("Escape");
	assert.equal(closed, 1);
	await act(async () => { (document.querySelector('[data-testid="set-complete-stay"]') as HTMLElement).click(); });
	assert.equal(closed, 2);
	await act(async () => {
		const outside = document.querySelector('[data-testid="set-complete-dialog"]')!;
		outside.dispatchEvent(new dom.window.Event("mousedown", { bubbles: true }));
	});
	assert.equal(closed, 3);
	await act(async () => { (document.querySelector('[data-testid="set-complete-main"]') as HTMLElement).click(); });
	assert.equal(main, 1);
	assert.equal(closed, 3);
});

it("keeps Tab inside the panel", async () => {
	await open();
	const stay = document.querySelector('[data-testid="set-complete-stay"]') as HTMLElement;
	const mainButton = document.querySelector('[data-testid="set-complete-main"]') as HTMLElement;
	focused = stay;
	assert.equal((await press("Tab")).defaultPrevented, true);
	assert.equal(focused, mainButton);
	assert.equal((await press("Tab", true)).defaultPrevented, true);
	assert.equal(focused, stay);
});

it("stops the page behind from scrolling while it is open, and lets it scroll again after", async () => {
	document.body.style.overflow = "";
	await open();
	assert.equal(document.body.style.overflow, "hidden");
	await act(async () => { root!.unmount(); });
	root = undefined;
	assert.equal(document.body.style.overflow, "");
});

it("brings Tab and Shift+Tab from anywhere on the page into the panel", async () => {
	await open();
	const outside = document.createElement("input");
	document.body.append(outside);
	focused = outside;
	assert.equal((await press("Tab")).defaultPrevented, true);
	assert.equal(focused, document.querySelector('[data-testid="set-complete-main"]'));
	focused = outside;
	assert.equal((await press("Tab", true)).defaultPrevented, true);
	assert.equal(focused, document.querySelector('[data-testid="set-complete-stay"]'));
	// With nothing focused at all (the body), too.
	focused = undefined;
	assert.equal((await press("Tab")).defaultPrevented, true);
	assert.equal(focused, document.querySelector('[data-testid="set-complete-main"]'));
	outside.remove();
});
