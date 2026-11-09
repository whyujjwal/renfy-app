/**
 * Signed session cookies for the hosting gateway. The cookie holds the
 * person's id and their epoch; the gateway compares the epoch with the one on
 * their account, so "sign out everywhere" is a single number going up.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "renfy_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SKEW_MS = 5 * 60 * 1000;

export interface SessionClaims {
	userId: string;
	epoch: number;
}
export interface Session extends SessionClaims {
	issuedAt: number;
}

function mac(payload: string, secret: string): string {
	return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signSession(claims: SessionClaims, secret: string, now: number = Date.now()): string {
	const payload = Buffer.from(JSON.stringify({ u: claims.userId, e: claims.epoch, i: now })).toString("base64url");
	return `${payload}.${mac(payload, secret)}`;
}

export function readSession(value: string | undefined, secret: string, now: number = Date.now()): Session | null {
	if (!value) return null;
	const parts = value.split(".");
	if (parts.length !== 2) return null;
	const [payload, given] = parts as [string, string];
	const expected = Buffer.from(mac(payload, secret));
	const actual = Buffer.from(given);
	if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
	try {
		const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; e?: unknown; i?: unknown };
		if (typeof data.u !== "string" || typeof data.e !== "number" || typeof data.i !== "number") return null;
		if (data.i > now + SKEW_MS) return null;
		if (now - data.i > SESSION_MAX_AGE_SECONDS * 1000) return null;
		return { userId: data.u, epoch: data.e, issuedAt: data.i };
	} catch {
		return null;
	}
}

export function sessionCookie(value: string, opts: { secure: boolean }): string {
	return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${opts.secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(opts: { secure: boolean }): string {
	return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${opts.secure ? "; Secure" : ""}`;
}

export function parseCookies(header: string | undefined): Record<string, string> {
	const out: Record<string, string> = {};
	if (!header) return out;
	for (const part of header.split(";")) {
		const i = part.indexOf("=");
		if (i < 0) continue;
		const name = part.slice(0, i).trim();
		if (!name || name in out) continue;
		const raw = part.slice(i + 1).trim();
		try {
			out[name] = decodeURIComponent(raw);
		} catch {
			out[name] = raw;
		}
	}
	return out;
}
