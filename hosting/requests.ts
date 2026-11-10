/**
 * Invite requests: a visitor asks for an invite, the owner reads the list in
 * Settings, People. One small JSON file (mode 0600, written atomically) holding
 * only the open requests. Node built-ins only.
 */
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export interface InviteRequest {
	id: string;
	/** Lowercased. */
	email: string;
	note: string;
	createdAt: string;
}

export const NOTE_MAX = 280;
export const EMAIL_MAX = 254;
export const MAX_OPEN_REQUESTS = 500;
const EMAIL_PART = "[^\\s@<>\"',;:()\\[\\]\\\\]+";
const EMAIL_SHAPE = new RegExp(`^${EMAIL_PART}@${EMAIL_PART}\\.${EMAIL_PART}$`);

export type AddResult = "added" | "duplicate" | "full" | "invalid";

/** The email, lowercased and trimmed, or null when it is not a plausible single address. */
export function cleanRequestEmail(raw: string): string | null {
	const email = raw.trim().toLowerCase();
	return email.length > 0 && email.length <= EMAIL_MAX && EMAIL_SHAPE.test(email) ? email : null;
}

/** One line of plain text: control characters and line breaks (also \r, U+2028, U+2029) become spaces, capped by code points. */
export function cleanRequestNote(raw: string): string {
	const flat = raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/ {2,}/g, " ").trim();
	return Array.from(flat).slice(0, NOTE_MAX).join("").trim();
}

export function openRequests(file: string, options: { now?: () => Date; maxOpen?: number } = {}) {
	const now = options.now ?? (() => new Date());
	const maxOpen = options.maxOpen ?? MAX_OPEN_REQUESTS;
	let list: InviteRequest[] = [];

	let text: string | undefined;
	try {
		text = fs.readFileSync(file, "utf8");
	} catch {
		// missing or unreadable: start empty
	}
	if (text !== undefined) {
		try {
			const parsed = JSON.parse(text) as { requests?: unknown } | null;
			if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.requests)) throw new Error("not a list");
			for (const r of parsed.requests as unknown[]) {
				if (!r || typeof r !== "object") continue;
				const o = r as Record<string, unknown>;
				const email = typeof o.email === "string" ? cleanRequestEmail(o.email) : null;
				if (typeof o.id !== "string" || !o.id || !email || typeof o.createdAt !== "string" || Number.isNaN(Date.parse(o.createdAt))) continue;
				if (list.some((x) => x.email === email)) continue;
				list.push({ id: o.id, email, note: cleanRequestNote(typeof o.note === "string" ? o.note : ""), createdAt: o.createdAt });
			}
		} catch {
			// A broken file must not stop sign-in: keep a copy for the owner and start fresh.
			try {
				fs.writeFileSync(`${file}.broken`, text, { mode: 0o600 });
			} catch {
				// nothing more to do
			}
			list = [];
		}
	}

	function save(): void {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const tmp = `${file}.${process.pid}.tmp`;
		fs.writeFileSync(tmp, `${JSON.stringify({ version: 1, requests: list }, null, 2)}\n`, { mode: 0o600 });
		fs.renameSync(tmp, file);
	}

	return {
		add(input: { email: string; note: string }): AddResult {
			const email = cleanRequestEmail(input.email);
			if (!email) return "invalid";
			if (list.some((r) => r.email === email)) return "duplicate";
			if (list.length >= maxOpen) return "full";
			list.push({ id: randomUUID().replace(/-/g, ""), email, note: cleanRequestNote(input.note), createdAt: now().toISOString() });
			save();
			return "added";
		},
		/** Open requests, newest first. */
		list: (): InviteRequest[] => [...list].reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
		count: (): number => list.length,
		get: (id: string): InviteRequest | undefined => list.find((r) => r.id === id),
		/** Removes a request (invited or dismissed) and returns it. */
		close(id: string): InviteRequest | null {
			const found = list.find((r) => r.id === id);
			if (!found) return null;
			list = list.filter((r) => r !== found);
			save();
			return found;
		},
	};
}

export type Requests = ReturnType<typeof openRequests>;
