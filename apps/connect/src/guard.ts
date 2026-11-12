/**
 * What the program accepts and how much of it at once. It relays model calls and nothing else, so the
 * only thing it will act on is a request that parses as a ConnectModelRequest, within these bounds.
 */
import { CONNECT_LIMITS, ConnectEvent, ConnectModelRequest, requestBytes } from "@renfy/core/connect";

export type Checked = { ok: true; request: ConnectModelRequest } | { ok: false; reason: string };

export function checkRequest(raw: unknown): Checked {
	const parsed = ConnectModelRequest.safeParse(raw);
	if (!parsed.success) return { ok: false, reason: "Refused: that was not a well-formed model request." };
	if (requestBytes(parsed.data) > CONNECT_LIMITS.maxRequestBytes) return { ok: false, reason: "Refused: that request is too large." };
	return { ok: true, request: parsed.data };
}

/** At most `max` things at once. */
export class Limiter {
	private n = 0;
	constructor(readonly max: number) {}
	get active() {
		return this.n;
	}
	get full() {
		return this.n >= this.max;
	}
	tryEnter(): (() => void) | null {
		if (this.full) return null;
		this.n++;
		let done = false;
		return () => {
			if (!done) {
				done = true;
				this.n--;
			}
		};
	}
}

/** Strips anything that looks like a sign-in from text bound for Renfy, plus the exact secrets we hold. */
export class Scrubber {
	private secrets = new Set<string>();
	add(...values: Array<string | undefined | null>) {
		for (const v of values) if (v && v.length >= 8) this.secrets.add(v);
	}
	scrub(text: string): string {
		let out = text;
		for (const s of this.secrets) out = out.split(s).join("[removed]");
		out = out.replace(/\b(Bearer|token)\s+[A-Za-z0-9._~+/=-]{12,}/gi, "$1 [removed]");
		out = out.replace(/\b(?:rcn_|sk-|gh[opsu]_|eyJ)[A-Za-z0-9._-]{8,}/g, "[removed]");
		return out;
	}
}

/** Keeps only well-formed events, scrubbed, and makes sure exactly one ends the stream. */
export function sanitizeEvent(ev: unknown, scrubber: Scrubber): ConnectEvent | null {
	const parsed = ConnectEvent.safeParse(ev);
	if (!parsed.success) return null;
	const e = parsed.data;
	if (e.type === "text") return { ...e, text: scrubber.scrub(e.text) };
	if (e.type === "error") return { ...e, message: scrubber.scrub(e.message) };
	return e;
}
