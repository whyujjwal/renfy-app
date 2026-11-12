"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { keyEventName } from "@renfy/core/keyboard";
import { findAcrossSegments, stepMatch } from "@renfy/core/session-find";

const SCOPE = "[data-find-scope]";
const ALL = "renfy-find";
const ACTIVE = "renfy-find-active";

type HighlightRegistry = { set(name: string, h: unknown): void; delete(name: string): void };
const registry = (): HighlightRegistry | null => ((globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS?.highlights ?? null);
const makeHighlight = (ranges: Range[]) => {
	const H = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
	return H ? new H(...ranges) : null;
};

/** Text the learner can see and read: not what they typed, and not inside a closed hint or a hidden branch. */
function readable(node: Text, scope: Element): boolean {
	for (let el = node.parentElement; el && el !== scope.parentElement; el = el.parentElement) {
		const tag = el.tagName;
		if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SCRIPT" || tag === "STYLE") return false;
		if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return false;
		if (tag === "DETAILS" && !(el as HTMLDetailsElement).open) {
			// Only the summary of a closed details is on screen.
			const summary = node.parentElement?.closest("summary");
			if (!summary || summary.parentElement !== el) return false;
		}
		if (el === scope) break;
	}
	return true;
}

/** Tags that sit inside a line of text. Anything else (a paragraph, a list item, a line break) ends the line. */
const INLINE = new Set(["A", "ABBR", "B", "CITE", "CODE", "DEL", "EM", "I", "INS", "KBD", "MARK", "Q", "S", "SAMP", "SMALL", "SPAN", "STRONG", "SUB", "SUP", "U", "VAR"]);

/** The nearest element around a piece of text that is not just styling inside a line. */
function blockOf(node: Text, scope: Element): Element {
	let el = node.parentElement ?? scope;
	while (el !== scope && INLINE.has(el.tagName) && el.parentElement) el = el.parentElement;
	return el;
}

function collect(scope: Element, query: string): Range[] {
	const ranges: Range[] = [];
	if (!query) return ranges;
	// The pieces of text of one line in a row: "It keeps ", "the binding itself" (bold), ". Two functions".
	// A phrase may run across them, so they are searched as one text. A run never crosses into another block.
	let run: Text[] = [];
	let block: Element | null = null;
	const flush = () => {
		for (const m of findAcrossSegments(run.map((t) => t.data), query)) {
			const r = document.createRange();
			r.setStart(run[m.start.segment]!, m.start.offset);
			r.setEnd(run[m.end.segment]!, m.end.offset);
			ranges.push(r);
		}
		run = [];
		block = null;
	};
	const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		if (n.nodeType === Node.ELEMENT_NODE) {
			// A new paragraph, list item, table cell or line break: what came before is a line of its own.
			if (!INLINE.has((n as Element).tagName)) flush();
			continue;
		}
		const text = n as Text;
		const within = blockOf(text, scope);
		if (!readable(text, scope)) {
			flush();
			continue;
		}
		if (within !== block) flush();
		block = within;
		run.push(text);
	}
	flush();
	return ranges;
}

const STYLE_ID = "renfy-find-style";

/**
 * Find in session: a literal, case-insensitive search of the lesson text on screen. Opens on its shortcut.
 * Enter and Shift+Enter step through the matches, Esc closes it and gives focus back. Matches are marked with
 * the browser's page highlights, so the lesson's own markup is never touched.
 */
export function FindBar() {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [index, setIndex] = useState(0);
	const [version, setVersion] = useState(0);
	const input = useRef<HTMLInputElement>(null);
	const returnTo = useRef<HTMLElement | null>(null);

	useEffect(() => {
		const toggle = () => {
			setOpen((was) => {
				if (!was) returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
				return true;
			});
			requestAnimationFrame(() => {
				input.current?.focus();
				input.current?.select();
			});
		};
		window.addEventListener(keyEventName("find"), toggle);
		return () => window.removeEventListener(keyEventName("find"), toggle);
	}, []);

	// Matches are looked for again when the lesson changes under the bar (a new answer arrives).
	useEffect(() => {
		if (!open) return;
		const scope = document.querySelector(SCOPE);
		if (!scope) return;
		const watch = new MutationObserver(() => setVersion((v) => v + 1));
		watch.observe(scope, { childList: true, subtree: true, characterData: true });
		return () => watch.disconnect();
	}, [open]);

	const ranges = useMemo(() => {
		void version;
		if (!open) return [];
		const scope = document.querySelector(SCOPE);
		return scope ? collect(scope, query) : [];
	}, [open, query, version]);
	const active = ranges.length ? Math.min(index, ranges.length - 1) : -1;

	useEffect(() => {
		const reg = registry();
		if (!open || ranges.length === 0) {
			reg?.delete(ALL);
			reg?.delete(ACTIVE);
			return;
		}
		if (reg) {
			const all = makeHighlight(ranges);
			const now = makeHighlight([ranges[active]!]);
			if (all) reg.set(ALL, all);
			if (now) reg.set(ACTIVE, now);
		} else {
			// No page highlights in this browser: select the current match instead.
			const sel = window.getSelection();
			sel?.removeAllRanges();
			sel?.addRange(ranges[active]!);
		}
		ranges[active]!.startContainer.parentElement?.scrollIntoView?.({ block: "center", behavior: "auto" });
		return () => {
			reg?.delete(ALL);
			reg?.delete(ACTIVE);
		};
	}, [open, ranges, active]);

	// The two highlight colors come from the app's tokens.
	useEffect(() => {
		if (!open || document.getElementById(STYLE_ID)) return;
		const el = document.createElement("style");
		el.id = STYLE_ID;
		el.textContent = `::highlight(${ALL}){background-color:var(--rf-brand-soft);color:inherit}::highlight(${ACTIVE}){background-color:var(--rf-primary);color:var(--rf-card)}`;
		document.head.appendChild(el);
	}, [open]);

	const close = useCallback(() => {
		setOpen(false);
		const reg = registry();
		reg?.delete(ALL);
		reg?.delete(ACTIVE);
		returnTo.current?.focus?.();
		returnTo.current = null;
	}, []);

	if (!open) return null;
	const step = (dir: 1 | -1) => setIndex(stepMatch(active, ranges.length, dir));
	const status = !query ? "" : ranges.length === 0 ? "No matches" : `${active + 1} of ${ranges.length}`;

	return (
		<div role="search" className="sticky top-0 z-20 -mx-4 border-b border-border bg-background px-4 py-2 sm:-mx-6 sm:px-6">
			<div className="mx-auto flex max-w-3xl items-center gap-2">
				<input
					ref={input}
					value={query}
					onChange={(e) => {
						setQuery(e.target.value);
						setIndex(0);
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							e.preventDefault();
							e.stopPropagation();
							close();
						} else if (e.key === "Enter") {
							e.preventDefault();
							step(e.shiftKey ? -1 : 1);
						}
					}}
					aria-label="Find in this session"
					placeholder="Find in this session"
					autoComplete="off"
					spellCheck={false}
					className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 text-base focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px]"
				/>
				<span role="status" aria-live="polite" className="min-w-16 text-sm text-muted-foreground">
					{status}
				</span>
				<button type="button" aria-label="Previous match" disabled={ranges.length === 0} onClick={() => step(-1)} className="flex size-10 items-center justify-center rounded-xl hover:bg-accent disabled:opacity-50">
					<ChevronUp className="size-4" aria-hidden="true" />
				</button>
				<button type="button" aria-label="Next match" disabled={ranges.length === 0} onClick={() => step(1)} className="flex size-10 items-center justify-center rounded-xl hover:bg-accent disabled:opacity-50">
					<ChevronDown className="size-4" aria-hidden="true" />
				</button>
				<button type="button" aria-label="Close find" onClick={close} className="flex size-10 items-center justify-center rounded-xl hover:bg-accent">
					<X className="size-4" aria-hidden="true" />
				</button>
			</div>
		</div>
	);
}
