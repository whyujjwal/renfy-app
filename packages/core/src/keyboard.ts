/**
 * Keyboard shortcuts: the one table every shortcut comes from. Pure (no React, no window), so the cheat
 * sheet, the dispatcher, the settings editor and the server's check of a saved map all share it.
 *
 * Ported from LearnHarness `src/core/keyboard.ts` (AGPL-3.0). Overrides are saved per learner on the server
 * (not in localStorage), so they follow the learner to every browser.
 *
 * A binding is a lower-case string: "mod+d", "shift+tab", "mod+shift+f", "?", "f2". `mod` is Cmd on a Mac
 * and Ctrl elsewhere, and both are accepted live on every platform. Order is fixed: mod, alt, shift, key.
 */

export type KeyAction =
	| "quick-search"
	| "open-settings"
	| "toggle-sidebar"
	| "sessions-search"
	| "new-session"
	| "toggle-dictation"
	| "side-question"
	| "rename-session"
	| "find"
	| "cheat-sheet";

export type KeyScope = "global" | "chat";

export interface KeyActionDef {
	id: KeyAction;
	/** What the cheat sheet and the settings list call it. */
	label: string;
	scope: KeyScope;
	binding: string;
}

/** Add rows at the end. Nothing else reads the list by position. */
export const KEYBOARD_ACTIONS: readonly KeyActionDef[] = [
	{ id: "quick-search", label: "Search or jump to", scope: "global", binding: "mod+j" },
	{ id: "open-settings", label: "Open settings", scope: "global", binding: "mod+," },
	{ id: "toggle-sidebar", label: "Toggle the sidebar", scope: "global", binding: "mod+b" },
	{ id: "sessions-search", label: "Search sessions", scope: "global", binding: "mod+shift+f" },
	{ id: "new-session", label: "New session", scope: "global", binding: "alt+n" },
	{ id: "cheat-sheet", label: "Show the shortcuts", scope: "global", binding: "?" },
	{ id: "toggle-dictation", label: "Start or stop dictation", scope: "chat", binding: "mod+d" },
	{ id: "side-question", label: "Ask a side question", scope: "chat", binding: "mod+shift+s" },
	{ id: "rename-session", label: "Rename this session", scope: "chat", binding: "f2" },
	{ id: "find", label: "Find in this session", scope: "chat", binding: "mod+f" },
];

export const KEY_ACTION_IDS: readonly string[] = KEYBOARD_ACTIONS.map((a) => a.id);
export type KeymapOverrides = Partial<Record<KeyAction, string>>;

export function isKeyAction(id: string): id is KeyAction {
	return KEY_ACTION_IDS.includes(id);
}

const MODS = ["mod", "alt", "shift"] as const;
const ALIASES: Record<string, string> = {
	ctrl: "mod",
	control: "mod",
	cmd: "mod",
	command: "mod",
	meta: "mod",
	option: "alt",
	esc: "escape",
	return: "enter",
	" ": "space",
	up: "arrowup",
	down: "arrowdown",
	left: "arrowleft",
	right: "arrowright",
};

/** A typed or stored binding in canonical form, or null when it is not a binding at all. */
export function normalizeBinding(input: string): string | null {
	const raw = input.trim().toLowerCase();
	if (!raw) return null;
	if (raw === "?") return "?";
	// A trailing "+" is the plus key: "mod++".
	const parts: string[] = raw.endsWith("++") ? [...raw.slice(0, -2).split("+").filter(Boolean), "+"] : raw.split("+").map((p) => p.trim());
	if (parts.some((p) => p === "")) return null;
	const key = ALIASES[parts[parts.length - 1]!] ?? parts[parts.length - 1]!;
	const mods = new Set(parts.slice(0, -1).map((p) => ALIASES[p] ?? p));
	for (const m of mods) if (!(MODS as readonly string[]).includes(m)) return null;
	if ((MODS as readonly string[]).includes(key)) return null;
	return [...MODS.filter((m) => mods.has(m)), key].join("+");
}

/**
 * A binding read off a key press. A bare printable key bakes its shift in ("?" not "shift+/"); with a
 * modifier, shift is explicit. With Ctrl, Cmd or Alt held, a non-ASCII character falls back to its physical
 * A-Z or comma key, so a Russian Ctrl+л still matches Mod+K.
 */
/** The parts of a KeyboardEvent this reads, so core needs no DOM types. */
export interface KeyLike {
	key: string;
	code?: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
}

export function eventBinding(e: KeyLike): string {
	const mod = e.metaKey || e.ctrlKey;
	const named = (ALIASES[e.key.toLowerCase()] ?? e.key.toLowerCase());
	if (e.key.length === 1 && !mod && !e.altKey) return e.key === " " ? "space" : e.key.toLowerCase();
	const mods: string[] = [];
	if (mod) mods.push("mod");
	if (e.altKey) mods.push("alt");
	if (e.shiftKey) mods.push("shift");
	return [...mods, modifiedKey(e, named)].join("+");
}

function modifiedKey(e: KeyLike, named: string): string {
	if (e.key.length !== 1 || e.key <= "\x7f" || !(e.metaKey || e.ctrlKey || e.altKey)) return named;
	if (e.code === "Comma") return ",";
	const letter = /^Key([A-Z])$/.exec(e.code ?? "");
	return letter?.[1] ? letter[1].toLowerCase() : named;
}

/** Combinations the browser or the text field needs. */
const RESERVED: Record<string, string> = {
	"mod+c": "copy",
	"mod+v": "paste",
	"mod+x": "cut",
	"mod+a": "select all",
	"mod+z": "undo",
	"mod+y": "redo",
	"mod+shift+z": "redo",
	"mod+w": "close the tab",
	"mod+t": "open a tab",
	"mod+r": "reload",
	"mod+l": "the address bar",
	"mod+q": "quit",
};

const label = (id: KeyAction) => KEYBOARD_ACTIONS.find((a) => a.id === id)?.label ?? id;

export function effectiveBindings(overrides: KeymapOverrides): Record<KeyAction, string> {
	const out = {} as Record<KeyAction, string>;
	for (const a of KEYBOARD_ACTIONS) out[a.id] = overrides[a.id] ?? a.binding;
	return out;
}

/** Which action a binding fires, if any. */
export function actionFor(binding: string, overrides: KeymapOverrides): KeyAction | undefined {
	const all = effectiveBindings(overrides);
	return KEYBOARD_ACTIONS.find((a) => all[a.id] === binding)?.id;
}

/**
 * Why a binding cannot be given to an action, in words for the learner, or null when it can. `binding` may be
 * typed loosely; it is normalised first.
 */
export function bindingProblem(binding: string, overrides: KeymapOverrides, forAction: KeyAction): string | null {
	const b = normalizeBinding(binding);
	if (!b) return "That is not a key combination. Press the keys you want to use.";
	const key = b.split("+").pop()!;
	const hasMod = b.includes("mod+") || b.includes("alt+");
	if (key === "tab") return "Tab is used to move between fields. Pick another key.";
	if (key === "escape") return "Esc is used to close things. Pick another key.";
	if (key === "enter" || key === "space") return "Enter and Space are used to send and press buttons. Pick another key.";
	if (!hasMod && b !== "?" && !/^f([1-9]|1[0-2])$/.test(b)) return "Add Ctrl, Cmd or Alt, so it does not fire while you type.";
	const reserved = RESERVED[b];
	if (reserved) return `${formatBinding(b, false)} is reserved for ${reserved}. Pick another key.`;
	const owner = actionFor(b, overrides);
	if (owner && owner !== forAction) return `${formatBinding(b, false)} already does "${label(owner)}". Change that one first, or pick another key.`;
	return null;
}

export type CleanKeymap = { ok: true; overrides: KeymapOverrides } | { ok: false; error: string };

/**
 * A map from the server's request or the database, made safe: unknown actions are dropped, bindings are
 * normalised, an override equal to its default is not kept, and a clash between two is an error.
 */
export function cleanKeymap(raw: Record<string, unknown>): CleanKeymap {
	const overrides: KeymapOverrides = {};
	for (const [id, value] of Object.entries(raw)) {
		if (!isKeyAction(id) || typeof value !== "string") continue;
		const b = normalizeBinding(value);
		if (!b) return { ok: false, error: `"${value}" is not a key combination.` };
		const def = KEYBOARD_ACTIONS.find((a) => a.id === id)!;
		if (b !== def.binding) overrides[id] = b;
	}
	const all = effectiveBindings(overrides);
	for (const a of KEYBOARD_ACTIONS) {
		const key = overrides[a.id];
		if (key === undefined) continue;
		const problem = bindingProblem(key, { ...overrides, [a.id]: undefined }, a.id);
		if (problem) return { ok: false, error: problem };
		const clash = KEYBOARD_ACTIONS.find((o) => o.id !== a.id && all[o.id] === key);
		if (clash) return { ok: false, error: `${formatBinding(key, false)} is set for both "${a.label}" and "${clash.label}".` };
	}
	return { ok: true, overrides };
}

const MAC_GLYPH: Record<string, string> = { mod: "⌘", alt: "⌥", shift: "⇧" };
const PC_GLYPH: Record<string, string> = { mod: "Ctrl+", alt: "Alt+", shift: "Shift+" };
const KEY_GLYPH: Record<string, string> = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→", enter: "Enter", tab: "Tab", escape: "Esc", space: "Space" };

/** "mod+shift+f" as "⌘⇧F" on a Mac and "Ctrl+Shift+F" elsewhere. */
export function formatBinding(binding: string, mac: boolean): string {
	const parts = binding.split("+");
	const key = parts.pop()!;
	const glyphs = parts.map((p) => (mac ? MAC_GLYPH : PC_GLYPH)[p] ?? p);
	return glyphs.join("") + (KEY_GLYPH[key] ?? key.toUpperCase());
}

/** True when a key press lands in a field you type in. */
export function isTypingTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
	if (!target) return false;
	const tag = target.tagName;
	return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable === true;
}

/** The window event a global action is sent on, for the screen that owns it. */
export function keyEventName(action: KeyAction): string {
	return `renfy:key-${action}`;
}
