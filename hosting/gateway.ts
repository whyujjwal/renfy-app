/**
 * The Renfy sign-in gateway: accounts, invites, password resets and signed
 * sessions, plus a reverse proxy to one private Renfy process per person.
 * Run it with `node hosting/gateway.ts` (Node built-ins only, erasable
 * TypeScript only).
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import * as fs from "node:fs";
import http from "node:http";
import * as path from "node:path";
import { openAccounts, normalizeEmail, checkHandle, type Invite, type User } from "./accounts.ts";
import { landingPage, LANDING_CSP } from "./landing-page.ts";
import { pricingPage } from "./pricing-page.ts";
import { parsePricing } from "./pricing.ts";
import { TZ_SCRIPT_HASH, errorPage, joinPage, requestInvitePage, requestSentPage, resetPage, signInPage, waking } from "./pages.ts";
import { cleanRequestEmail, openRequests } from "./requests.ts";
import { dayIn, noProfilePage, profilePage, readPublicProfile, tooManyPage } from "./profile-page.ts";
import { passwordProblem, verifyPasswordHash } from "./passwords.ts";
import { proxyRequest } from "./proxy.ts";
import { SESSION_COOKIE, clearSessionCookie, parseCookies, readSession, sessionCookie, signSession } from "./session.ts";
import { readLedger, sumLedger } from "./ledger.ts";
import { DEFAULT_ALLOWED_MODELS, PLANS, budgetFor, parseAllowedModels, parseBudgets, periodFor, planOf, type Entitlement, type Plan, type PlanConfig } from "./plans.ts";
import { SEARCH_KEY_NAMES, createSpawner } from "./spawner.ts";

export type Signups = "invite" | "open" | "closed";

export interface GatewayConfig {
	dataDir: string;
	ownerEmail: string;
	/** For example https://learn.renfy.org. When empty, links use the address the visitor used. */
	publicUrl?: string;
	secret?: string;
	signups: Signups;
	appDir: string;
	idleMinutes: number;
	sharedEnv: Record<string, string>;
	sourceUrl: string;
	/** RENFY_PRICING=on shows the public /pricing page, the landing teaser and the nav link. Off by default. */
	pricing?: boolean;
	/** One-time code needed to create the owner account. Made up at start-up when left out. At least 12 characters. */
	setupCode?: string;
	/** Believe x-forwarded-for / x-forwarded-proto (only behind Caddy or another proxy you run). */
	trustProxy?: boolean;
	/** Monthly AI budgets, the trial length and the two allowed models. Defaults apply when left out. */
	limits?: Partial<Limits>;
}

export interface Limits {
	budgets: Record<string, number>;
	trialDays: number;
	allowedModels: { tutor: string; helper: string };
	defaultPlan: Plan;
	finishAllowanceUsd: number;
	sessionGraceMinutes: number;
	unpricedCallUsd: number;
}

const MAX_BODY = 64 * 1024;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_PER_EMAIL_IP = 10;
/** Failures for one email, from anywhere, after which answers slow down (the password is still checked). */
const SLOW_AFTER_PER_EMAIL = 40;
const SLOW_DELAY_MS = 1000;
/** Failures from one address across all emails: scrypt costs CPU. */
const RATE_MAX_PER_IP = 50;
/** Invite requests: posts per client address per hour, and sign-up / reset attempts per address per window. */
const REQUEST_WINDOW_MS = 60 * 60 * 1000;
const REQUEST_MAX_PER_IP = 5;
const JOIN_MAX_PER_IP = 20;
const RESET_MAX_PER_IP = 20;
const SWEEP_ABOVE = 2000;
const WAKE_WAIT_MS = 30_000;
const OWNER_ONLY = { error: "Only the owner can do that." };
const PAGE_HEADERS: http.OutgoingHttpHeaders = {
	"content-type": "text/html; charset=utf-8",
	"cache-control": "no-store",
	"x-frame-options": "DENY",
	"x-content-type-options": "nosniff",
	"referrer-policy": "same-origin",
	"content-security-policy":
		`default-src 'none'; script-src 'sha256-${TZ_SCRIPT_HASH}'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
};

/** The files served at /site/<name> before sign-in: a fixed list, read once at start into memory. A path is never built from the address. */
const SITE_DIR = path.join(import.meta.dirname, "site");
const SITE_TYPES: Record<string, string> = { ".webp": "image/webp", ".woff2": "font/woff2" };
const SITE_FILES = new Map<string, { type: string; bytes: Buffer }>();
for (const name of [
	"bricolage.woff2", "instrument.woff2", "mono.woff2",
	"app-today-light.webp", "app-today-dark.webp", "app-finish-light.webp", "app-finish-dark.webp",
	"app-notebook-light.webp", "app-notebook-dark.webp", "app-progress-light.webp", "app-progress-dark.webp",
	"app-tracks-light.webp", "app-tracks-dark.webp",
	"book.webp", "cards.webp", "cube.webp", "dumbbell.webp", "stopwatch.webp",
	"kettlebell-cobalt.webp", "kettlebell-sun.webp", "kettlebell-mint.webp",
	"book-closed-cobalt.webp", "book-closed-coral.webp", "book-closed-mint.webp", "book-closed-sun.webp", "book-closed-violet.webp",
]) {
	try {
		SITE_FILES.set(name, { type: SITE_TYPES[path.extname(name)] ?? "application/octet-stream", bytes: fs.readFileSync(path.join(SITE_DIR, name)) });
	} catch {
		console.error(`[gateway] site file missing, /site/${name} will answer 404: ${path.join(SITE_DIR, name)}`);
	}
}

/** Public profile pages: requests per client address per minute. */
const PROFILE_WINDOW_MS = 60 * 1000;
const PROFILE_MAX_PER_IP = 60;
const ADDRESS_WINDOW_MS = 60 * 60 * 1000;
const ADDRESS_MAX_PER_HOUR = 10;
/** Headers for the public profile route only (it must not take the shared no-store). */
const PROFILE_SECURITY: http.OutgoingHttpHeaders = {
	"content-type": "text/html; charset=utf-8",
	"content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	"x-robots-tag": "noindex",
	"x-content-type-options": "nosniff",
	"x-frame-options": "DENY",
	"referrer-policy": "no-referrer",
};

class Limiter {
	readonly windowMs: number;
	hits = new Map<string, number[]>();
	constructor(windowMs: number = RATE_WINDOW_MS) {
		this.windowMs = windowMs;
	}
	recent(key: string, now: number): number {
		const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
		if (list.length > 0) this.hits.set(key, list);
		else this.hits.delete(key);
		return list.length;
	}
	fail(key: string, now: number): void {
		if (this.hits.size > SWEEP_ABOVE) this.sweep(now);
		this.recent(key, now);
		this.hits.set(key, [...(this.hits.get(key) ?? []), now]);
	}
	/** Drops every entry whose hits are all older than the window, so the map cannot grow without bound. */
	sweep(now: number): void {
		for (const key of [...this.hits.keys()]) this.recent(key, now);
	}
	clear(key: string): void {
		this.hits.delete(key);
	}
}

function loadSecret(config: GatewayConfig): string {
	if (config.secret) {
		if (config.secret.length < 16) throw new Error("RENFY_SECRET is too short. Use at least 16 characters, or leave it empty and Renfy will make one.");
		return config.secret;
	}
	const file = path.join(config.dataDir, "secret");
	try {
		const existing = fs.readFileSync(file, "utf8").trim();
		if (existing.length >= 16) return existing;
	} catch {
		// make one below
	}
	const secret = randomBytes(48).toString("hex");
	fs.writeFileSync(file, `${secret}\n`, { mode: 0o600 });
	fs.chmodSync(file, 0o600);
	return secret;
}

async function readBody(req: http.IncomingMessage): Promise<string> {
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req) {
		size += (chunk as Buffer).length;
		if (size > MAX_BODY) throw Object.assign(new Error("Too big."), { status: 413 });
		chunks.push(chunk as Buffer);
	}
	return Buffer.concat(chunks).toString("utf8");
}

/** Form or JSON body as a plain string map. */
async function readFields(req: http.IncomingMessage): Promise<Record<string, unknown>> {
	const text = await readBody(req);
	if (!text) return {};
	if ((req.headers["content-type"] ?? "").includes("application/json")) {
		try {
			const v = JSON.parse(text) as unknown;
			return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
		} catch {
			throw Object.assign(new Error("That request could not be read."), { status: 400 });
		}
	}
	return Object.fromEntries(new URLSearchParams(text));
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Only addresses on this site; never another host. */
export function safeNext(next: string): string {
	// Control characters (a tab survives into a Location header and browsers drop it, turning /<tab>/x into //x) and backslashes are never wanted.
	if (/[\x00-\x1f\x7f\\]/.test(next)) return "/";
	if (!next.startsWith("/") || next.startsWith("//")) return "/";
	try {
		const base = "http://renfy.invalid";
		const url = new URL(next, base);
		if (url.origin !== base) return "/";
		return url.pathname + url.search + url.hash;
	} catch {
		return "/";
	}
}

const SETUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeSetupCode = (): string => [0, 1, 2].map(() => Array.from({ length: 4 }, () => SETUP_ALPHABET[randomInt(SETUP_ALPHABET.length)]).join("")).join("-");

/** Compares without leaking where the texts differ. */
function sameText(a: string, b: string): boolean {
	const ha = createHash("sha256").update(a).digest();
	const hb = createHash("sha256").update(b).digest();
	return timingSafeEqual(ha, hb);
}

const validTimeZone = (tz: string): boolean => {
	if (!tz || tz.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(tz)) return false;
	try {
		new Intl.DateTimeFormat("en", { timeZone: tz });
		return true;
	} catch {
		return false;
	}
};

export function createGateway(config: GatewayConfig) {
	fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
	const secret = loadSecret(config);
	const limits: Limits = {
		budgets: config.limits?.budgets ?? parseBudgets(undefined),
		trialDays: config.limits?.trialDays ?? 7,
		allowedModels: config.limits?.allowedModels ?? parseAllowedModels(undefined),
		defaultPlan: config.limits?.defaultPlan ?? "trial",
		finishAllowanceUsd: config.limits?.finishAllowanceUsd ?? 1,
		sessionGraceMinutes: config.limits?.sessionGraceMinutes ?? 30,
		unpricedCallUsd: config.limits?.unpricedCallUsd ?? 0.1,
	};
	const planConfig: PlanConfig = { budgets: limits.budgets, trialDays: limits.trialDays };
	const hasAiKeys = Object.keys(config.sharedEnv).some((n) => !SEARCH_KEY_NAMES.includes(n));
	const accounts = openAccounts(path.join(config.dataDir, "accounts.json"), { defaultPlan: limits.defaultPlan });
	/** What one person's Renfy is told about their plan; their process reads it fresh. */
	const entitlementFor = (id: string): Entitlement | undefined => {
		const u = accounts.byId(id);
		if (!u) return undefined;
		const plan = planOf(u.plan);
		return {
			plan,
			anchor: u.planStartedAt ?? u.createdAt,
			sharedKey: hasAiKeys && plan !== "own_key",
			budgets: limits.budgets,
			trialDays: limits.trialDays,
			allowedModels: limits.allowedModels,
			ownerName: accounts.list().find((m) => m.role === "owner")?.name ?? "",
			finishAllowanceUsd: limits.finishAllowanceUsd,
			sessionGraceMinutes: limits.sessionGraceMinutes,
			unpricedCallUsd: limits.unpricedCallUsd,
			updatedAt: new Date().toISOString(),
		};
	};
	const spawner = createSpawner({
		entitlementFor,
		envFor: (id): Record<string, string> => {
			const timeZone = accounts.byId(id)?.timeZone;
			return timeZone ? { TZ: timeZone } : {};
		},
		appDir: config.appDir,
		usersDir: path.join(config.dataDir, "users"),
		sharedEnv: config.sharedEnv,
		sourceUrl: config.sourceUrl,
		idleMs: config.idleMinutes * 60_000,
	});
	const limiter = new Limiter();
	const requestLimiter = new Limiter(REQUEST_WINDOW_MS);
	const requests = openRequests(path.join(config.dataDir, "invite-requests.json"));
	const profileLimiter = new Limiter(PROFILE_WINDOW_MS);
	const addressLimiter = new Limiter(ADDRESS_WINDOW_MS);
	const ownerEmail = normalizeEmail(config.ownerEmail);
	if (config.setupCode !== undefined && config.setupCode.length < 12) throw new Error("RENFY_SETUP_CODE is too short. Use at least 12 characters, or leave it out and Renfy will make one.");
	const setupCode = config.setupCode ?? makeSetupCode();
	const fixedOrigin = config.publicUrl ? new URL(config.publicUrl).origin : "";

	const protoOf = (req: http.IncomingMessage): string => {
		if (fixedOrigin) return fixedOrigin.startsWith("https") ? "https" : "http";
		if (config.trustProxy) {
			const p = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0]?.trim();
			if (p === "https" || p === "http") return p;
		}
		return "http";
	};
	const originOf = (req: http.IncomingMessage): string => fixedOrigin || `${protoOf(req)}://${req.headers.host ?? "localhost"}`;
	const secureOf = (req: http.IncomingMessage): boolean => protoOf(req) === "https";
	const clientIp = (req: http.IncomingMessage): string => {
		if (config.trustProxy) {
			const parts = String(req.headers["x-forwarded-for"] ?? "").split(",").map((p) => p.trim()).filter(Boolean);
			if (parts.length > 0) return parts[parts.length - 1] as string;
		}
		return req.socket.remoteAddress ?? "unknown";
	};

	function sendJson(res: http.ServerResponse, status: number, body?: unknown, headers: http.OutgoingHttpHeaders = {}): void {
		if (body === undefined) {
			res.writeHead(status, { "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers });
			res.end();
			return;
		}
		const text = JSON.stringify(body);
		res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-length": Buffer.byteLength(text), ...headers });
		res.end(text);
	}
	function sendHtml(res: http.ServerResponse, status: number, html: string, headers: http.OutgoingHttpHeaders = {}): void {
		res.writeHead(status, { ...PAGE_HEADERS, "content-length": Buffer.byteLength(html), ...headers });
		res.end(html);
	}
	function redirect(res: http.ServerResponse, status: number, location: string, cookies: string[] = []): void {
		res.writeHead(status, { location, "cache-control": "no-store", ...(cookies.length ? { "set-cookie": cookies } : {}) });
		res.end();
	}

	function currentUser(req: http.IncomingMessage): User | null {
		const session = readSession(parseCookies(req.headers.cookie)[SESSION_COOKIE], secret);
		if (!session) return null;
		const user = accounts.byId(session.userId);
		if (!user || user.disabled || user.epoch !== session.epoch) return null;
		if (!user.lastActiveAt || Date.now() - Date.parse(user.lastActiveAt) > 60_000) accounts.touch(user.id);
		return user;
	}
	const cookieFor = (user: User, req: http.IncomingMessage): string => sessionCookie(signSession({ userId: user.id, epoch: user.epoch }, secret), { secure: secureOf(req) });

	const ownerExists = () => accounts.list().some((u) => u.role === "owner");

	/** Saves the visitor's time zone if it is a real one; restarts their Renfy when it changed so "today" follows it. */
	async function rememberTimeZone(user: User, raw: unknown): Promise<void> {
		const tz = str(raw).trim();
		if (!validTimeZone(tz) || tz === user.timeZone) return;
		accounts.setTimeZone(user.id, tz);
		if (spawner.status(user.id) !== "stopped") await spawner.stop(user.id);
	}

	// ---- /auth pages -------------------------------------------------------

	async function signInPost(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
		const f = await readFields(req);
		const email = normalizeEmail(str(f.email));
		const next = str(f.next);
		const ipKey = `${clientIp(req)}|${email}`;
		const emailKey = `email|${email}`;
		const ipOnlyKey = `ip|${clientIp(req)}`;
		const now = Date.now();
		if (limiter.recent(ipKey, now) >= RATE_MAX_PER_EMAIL_IP || limiter.recent(ipOnlyKey, now) >= RATE_MAX_PER_IP) {
			sendHtml(res, 429, signInPage({ error: "Too many tries. Wait 15 minutes.", email, next, signups: config.signups }));
			return;
		}
		// Many failures for one email from anywhere only slow answers down; they never turn the right password away.
		if (limiter.recent(emailKey, now) > SLOW_AFTER_PER_EMAIL) await new Promise((r) => setTimeout(r, SLOW_DELAY_MS));
		const user = await accounts.authenticate(email, str(f.password));
		if (!user) {
			limiter.fail(ipKey, now);
			limiter.fail(emailKey, now);
			limiter.fail(ipOnlyKey, now);
			sendHtml(res, 401, signInPage({ error: "That email and password do not match. Check them and try again.", email, next, signups: config.signups }));
			return;
		}
		limiter.clear(ipKey);
		await rememberTimeZone(user, f.tz);
		redirect(res, 303, safeNext(next), [cookieFor(user, req)]);
	}

	async function joinPost(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
		const f = await readFields(req);
		const email = normalizeEmail(str(f.email));
		const name = str(f.name).trim();
		const code = str(f.code).trim();
		const password = str(f.password);
		const hasOwner = ownerExists();
		const mode = hasOwner ? "invite" : "owner";
		const show = (status: number, error: string) => sendHtml(res, status, joinPage({ mode, open: hasOwner && config.signups === "open", code: hasOwner ? code : "", error, email, name, signups: config.signups }));
		// Every attempt counts (account creation costs CPU, and invite codes must not be guessable by volume).
		const joinKey = `join|${clientIp(req)}`;
		const joinNow = Date.now();
		if (limiter.recent(joinKey, joinNow) >= JOIN_MAX_PER_IP) return show(429, "Too many tries. Wait 15 minutes.");
		limiter.fail(joinKey, joinNow);

		if (!hasOwner) {
			// Guessing the setup code is limited like guessing a password.
			const key = `setup|${clientIp(req)}`;
			const now = Date.now();
			if (limiter.recent(key, now) >= RATE_MAX_PER_EMAIL_IP) return show(429, "Too many tries. Wait 15 minutes.");
			if (email !== ownerEmail || !sameText(code, setupCode)) {
				limiter.fail(key, now);
				return show(403, "The setup code or email does not match. Check the code in the server log and the email you set up for the owner, then try again.");
			}
		}

		let role: "owner" | "member" | null = null;
		let usesInvite = false;
		if (!hasOwner) role = "owner";
		else if (config.signups === "open" && hasOwner) role = "member";
		else if (config.signups !== "closed" && code && accounts.inviteUsable(code, Date.now())) {
			role = "member";
			usesInvite = true;
		}
		if (!role) {
			show(403, code ? "That invite link has expired or was already used. Ask the owner for a new one." : "Renfy is invite-only. Ask the owner for an invite link.");
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return show(400, "Enter a valid email address.");
		if (!name || name.length > 80) return show(400, "Enter your name, up to 80 characters.");
		const problem = passwordProblem(password);
		if (problem) return show(400, problem);

		let user: User;
		try {
			user = await accounts.createUser({ email, name, password, role });
		} catch {
			return show(400, "That email already has an account. Sign in instead.");
		}
		if (usesInvite && !accounts.useInvite(code, user.id, Date.now())) {
			accounts.remove(user.id);
			return show(403, "That invite link was just used. Ask the owner for a new one.");
		}
		await rememberTimeZone(user, f.tz);
		redirect(res, 303, "/", [cookieFor(user, req)]);
	}

	/** Always the same calm page for a valid request, whether or not the email was known, full, or a bot. */
	async function requestInvitePost(req: http.IncomingMessage, res: http.ServerResponse, offered: boolean): Promise<void> {
		const f = await readFields(req);
		if (!offered) return redirect(res, 303, "/auth/join");
		const now = Date.now();
		const key = `request|${clientIp(req)}`;
		if (requestLimiter.recent(key, now) >= REQUEST_MAX_PER_IP) {
			return void sendHtml(res, 429, errorPage({ title: "Too many requests", message: "Please try again in an hour.", action: { href: "/", label: "Back to Renfy" } }), { "retry-after": "3600" });
		}
		requestLimiter.fail(key, now);
		if (str(f.website).trim()) return void sendHtml(res, 200, requestSentPage());
		const email = str(f.email);
		const note = str(f.note);
		// Someone who already has an account is not stored, and is told nothing different.
		const result = accounts.byEmail(email) ? (cleanRequestEmail(email) ? "duplicate" : "invalid") : requests.add({ email, note });
		if (result === "invalid") return void sendHtml(res, 400, requestInvitePage({ email: email.slice(0, 254), note: note.slice(0, 280), error: "Enter a valid email address." }));
		sendHtml(res, 200, requestSentPage());
	}

	async function resetPost(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
		const f = await readFields(req);
		const token = str(f.token);
		const resetKey = `reset|${clientIp(req)}`;
		const resetNow = Date.now();
		if (limiter.recent(resetKey, resetNow) >= RESET_MAX_PER_IP) return void sendHtml(res, 429, errorPage({ title: "Too many tries", message: "Wait 15 minutes, then try again.", action: { href: "/auth/sign-in", label: "Go to sign in" } }));
		limiter.fail(resetKey, resetNow);
		const bad = () => sendHtml(res, 400, errorPage({ title: "This reset link does not work", message: "It has expired or was already used. Ask the owner for a new link.", action: { href: "/auth/sign-in", label: "Go to sign in" } }));
		if (!accounts.resetUsable(token, Date.now())) return bad();
		const problem = passwordProblem(str(f.password));
		if (problem) return sendHtml(res, 400, resetPage({ token, error: problem }));
		const userId = accounts.consumeReset(token, Date.now());
		if (!userId) return bad();
		await accounts.setPassword(userId, str(f.password));
		redirect(res, 303, "/auth/sign-in?reset=1");
	}

	async function authRoute(req: http.IncomingMessage, res: http.ServerResponse, url: URL): Promise<void> {
		const method = req.method ?? "GET";
		const p = url.pathname;
		const get = method === "GET" || method === "HEAD";
		if (p === "/auth/sign-in") {
			if (get) {
				const user = currentUser(req);
				const next = url.searchParams.get("next") ?? "";
				if (user) return redirect(res, 302, safeNext(next));
				return sendHtml(res, 200, signInPage({ next, signups: config.signups, notice: url.searchParams.get("reset") ? "Your password is changed. Sign in with the new one." : undefined }));
			}
			if (method === "POST") return signInPost(req, res);
		}
		if (p === "/auth/join") {
			if (get) {
				const code = url.searchParams.get("code") ?? "";
				return sendHtml(res, 200, joinPage({ mode: ownerExists() ? "invite" : "owner", open: ownerExists() && config.signups === "open", code: ownerExists() ? code : "", signups: config.signups }));
			}
			if (method === "POST") return joinPost(req, res);
		}
		if (p === "/auth/request-invite") {
			const offered = config.signups === "invite" && ownerExists();
			if (get) {
				if (!offered) return redirect(res, 302, "/auth/join");
				return sendHtml(res, 200, requestInvitePage());
			}
			if (method === "POST") return requestInvitePost(req, res, offered);
		}
		if (p === "/auth/reset") {
			if (get) {
				const token = url.searchParams.get("token") ?? "";
				if (!accounts.resetUsable(token, Date.now())) {
					return sendHtml(res, 400, errorPage({ title: "This reset link does not work", message: "It has expired or was already used. Ask the owner for a new link.", action: { href: "/auth/sign-in", label: "Go to sign in" } }));
				}
				return sendHtml(res, 200, resetPage({ token }));
			}
			if (method === "POST") return resetPost(req, res);
		}
		if (p === "/auth/sign-out" && method === "POST") {
			await readBody(req).catch(() => "");
			return redirect(res, 303, "/auth/sign-in", [clearSessionCookie({ secure: secureOf(req) })]);
		}
		sendHtml(res, 404, errorPage({ title: "Page not found", message: "There is nothing at this address.", action: { href: "/", label: "Go to Renfy" } }));
	}

	// ---- /hosting-api ------------------------------------------------------

	const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, role: u.role });
	const inviteView = (i: Invite, origin: string) => {
		const usedBy = i.usedBy ? accounts.byId(i.usedBy) : undefined;
		return {
			code: i.code,
			link: `${origin}/auth/join?code=${i.code}`,
			...(i.note ? { note: i.note } : {}),
			createdAt: i.createdAt,
			expiresAt: i.expiresAt,
			...(i.usedAt ? { usedAt: i.usedAt } : {}),
			...(i.usedAt ? { usedByEmail: usedBy?.email ?? "(removed)" } : {}),
		};
	};
	const memberView = (u: User) => ({
		id: u.id,
		email: u.email,
		name: u.name,
		role: u.role,
		createdAt: u.createdAt,
		...(u.lastActiveAt ? { lastActiveAt: u.lastActiveAt } : {}),
		disabled: Boolean(u.disabled),
		handle: u.handle ?? null,
		profileBlocked: Boolean(u.profileBlocked),
		status: spawner.status(u.id),
		...planView(u),
	});
	/** The owner's view of one person's plan and this period's spend, in dollars. */
	function planView(u: User) {
		const plan = planOf(u.plan);
		const anchor = u.planStartedAt ?? u.createdAt;
		const period = periodFor(plan, anchor, Date.now(), planConfig);
		const budgetUsd = budgetFor(plan, planConfig);
		const lines = readLedger(spawner.usageFile(u.id));
		return {
			plan,
			planStartedAt: anchor,
			budgetUsd,
			spentUsd: budgetUsd === null ? sumLedger(lines, period.start) : Math.round(sumLedger(lines, period.start, period.end) * 100) / 100,
			periodEnd: Number.isFinite(period.end) ? new Date(period.end).toISOString() : null,
		};
	}

	async function apiRoute(req: http.IncomingMessage, res: http.ServerResponse, url: URL, user: User): Promise<void> {
		const method = req.method ?? "GET";
		const parts = url.pathname.replace(/^\/hosting-api\/?/, "").split("/").filter(Boolean);
		const [a, b, c] = parts;
		const origin = originOf(req);
		const isOwner = user.role === "owner";

		if (a === "me" && parts.length === 1) {
			if (method === "GET") return sendJson(res, 200, publicUser(user));
			if (method === "PATCH") {
				const name = str((await readFields(req)).name).trim();
				if (!name || name.length > 80) return sendJson(res, 400, { error: "Enter a name, up to 80 characters." });
				return sendJson(res, 200, publicUser(accounts.setName(user.id, name) ?? user));
			}
		}
		if (a === "profile" && parts.length === 1) {
			const view = (u: User) => ({ handle: u.handle ?? null, blocked: Boolean(u.profileBlocked) });
			if (method === "GET") return sendJson(res, 200, view(user));
			if (method === "PUT") {
				// Only the person's own address, and only the address: any other field (profileBlocked included) is ignored.
				const handle = (await readFields(req)).handle;
				if (typeof handle !== "string") return sendJson(res, 400, { error: "Use 3 to 30 letters, numbers or hyphens." });
				const now = Date.now();
				if (addressLimiter.recent(`addr|${user.id}`, now) >= ADDRESS_MAX_PER_HOUR) return sendJson(res, 429, { error: "Too many address changes. Wait an hour." });
				const set = accounts.setHandle(user.id, handle);
				if (!set.ok) return sendJson(res, 400, { error: set.error });
				addressLimiter.fail(`addr|${user.id}`, now);
				return sendJson(res, 200, view(set.user));
			}
		}
		if (a === "password" && parts.length === 1 && method === "POST") {
			const f = await readFields(req);
			const key = `pw|${user.id}`;
			const now = Date.now();
			if (limiter.recent(key, now) >= RATE_MAX_PER_EMAIL_IP) return sendJson(res, 429, { error: "Too many tries. Wait 15 minutes." });
			if (!(await verifyPasswordHash(str(f.current), user.passwordHash))) {
				limiter.fail(key, now);
				return sendJson(res, 400, { error: "That's not your current password." });
			}
			const problem = passwordProblem(str(f.next));
			if (problem) return sendJson(res, 400, { error: problem });
			const updated = await accounts.setPassword(user.id, str(f.next));
			if (!updated) return sendJson(res, 401, { error: "Sign in again." });
			return sendJson(res, 204, undefined, { "set-cookie": cookieFor(updated, req) });
		}
		if (a === "sign-out-everywhere" && parts.length === 1 && method === "POST") {
			accounts.bumpEpoch(user.id);
			return sendJson(res, 204, undefined, { "set-cookie": clearSessionCookie({ secure: secureOf(req) }) });
		}

		if (a === "invites" || a === "members" || a === "invite-requests") {
			if (!isOwner) return sendJson(res, 403, OWNER_ONLY);
		}
		if (a === "invites") {
			if (parts.length === 1 && method === "GET") return sendJson(res, 200, { invites: accounts.invites().map((i) => inviteView(i, origin)) });
			if (parts.length === 1 && method === "POST") {
				const note = str((await readFields(req)).note).trim().slice(0, 200);
				const invite = accounts.createInvite({ createdBy: user.id, note: note || undefined });
				return sendJson(res, 201, inviteView(invite, origin));
			}
			if (parts.length === 2 && method === "DELETE") {
				return accounts.revokeInvite(b as string) ? sendJson(res, 204) : sendJson(res, 404, { error: "There is no invite with that code." });
			}
		}
		if (a === "invite-requests") {
			const view = (r: { id: string; email: string; note: string; createdAt: string }) => ({ id: r.id, email: r.email, note: r.note, createdAt: r.createdAt });
			if (parts.length === 1 && method === "GET") return sendJson(res, 200, { requests: requests.list().map(view) });
			const found = b ? requests.get(b) : undefined;
			if (b && !found) return sendJson(res, 404, { error: "That request is already gone." });
			if (found && parts.length === 3 && c === "invite" && method === "POST") {
				const invite = accounts.createInvite({ createdBy: user.id, note: found.email });
				requests.close(found.id);
				return sendJson(res, 201, inviteView(invite, origin));
			}
			if (found && parts.length === 2 && method === "DELETE") {
				requests.close(found.id);
				return sendJson(res, 204);
			}
		}
		if (a === "members") {
			if (parts.length === 1 && method === "GET") return sendJson(res, 200, { members: accounts.list().map(memberView) });
			const target = b ? accounts.byId(b) : undefined;
			if (b && !target) return sendJson(res, 404, { error: "There is no member with that id." });
			if (target && parts.length === 2 && method === "PATCH") {
				if (target.id === user.id) return sendJson(res, 400, { error: "You cannot turn off your own account." });
				const f = await readFields(req);
				if (f.profileBlocked === undefined && f.plan === undefined && f.disabled === undefined) return sendJson(res, 400, { error: "Say whether to turn the account off or on." });
				if (f.profileBlocked !== undefined && typeof f.profileBlocked !== "boolean") return sendJson(res, 400, { error: "Say whether to switch the public profile off or on." });
				if (f.plan !== undefined && !(PLANS as readonly unknown[]).includes(f.plan)) return sendJson(res, 400, { error: "Choose Trial, Steady, Daily, Own key or Unlimited." });
				if (f.disabled !== undefined && typeof f.disabled !== "boolean") return sendJson(res, 400, { error: "Say whether to turn the account off or on." });
				let updated: User | undefined = target;
				if (typeof f.profileBlocked === "boolean") updated = accounts.setProfileBlocked(target.id, f.profileBlocked) ?? updated;
				if (f.plan !== undefined) {
					updated = accounts.setPlan(target.id, f.plan as Plan) ?? updated;
					spawner.refreshEntitlement(target.id);
				}
				if (typeof f.disabled === "boolean") {
					updated = accounts.setDisabled(target.id, f.disabled) ?? updated;
					if (f.disabled) await spawner.stop(target.id);
				}
				return sendJson(res, 200, memberView(updated));
			}
			if (target && parts.length === 3 && c === "reset" && method === "POST") {
				const token = accounts.createReset(target.id, 24);
				return sendJson(res, 200, { link: `${origin}/auth/reset?token=${token}` });
			}
			if (target && parts.length === 2 && method === "DELETE") {
				if (target.id === user.id) return sendJson(res, 400, { error: "You cannot remove your own account." });
				await spawner.stop(target.id);
				accounts.remove(target.id);
				fs.rmSync(spawner.folder(target.id), { recursive: true, force: true });
				return sendJson(res, 204);
			}
		}
		sendJson(res, 404, { error: "Not found." });
	}

	// ---- proxying to the person's own Renfy --------------------------------

	async function toPersonalRenfy(req: http.IncomingMessage, res: http.ServerResponse, url: URL, user: User): Promise<void> {
		const isApi = url.pathname === "/api" || url.pathname.startsWith("/api/");
		const readOnly = req.method === "GET" || req.method === "HEAD";
		const wantsPage = readOnly && !isApi && String(req.headers.accept ?? "").includes("text/html");
		const status = spawner.status(user.id);
		if (status !== "running" && wantsPage) {
			if (status === "stopped") {
				const failure = spawner.lastFailure(user.id);
				if (failure) {
					spawner.clearFailure(user.id);
					return sendHtml(res, 502, errorPage({ title: "Renfy did not start", message: "Your Renfy could not start. Wait a moment, then try again. If it keeps happening, tell the owner." }));
				}
				spawner.ensure(user.id).catch(() => undefined);
			}
			return sendHtml(res, 200, waking());
		}
		let child;
		try {
			let timer: NodeJS.Timeout | undefined;
			const timeout = new Promise<never>((_, reject) => {
				timer = setTimeout(() => reject(Object.assign(new Error("slow"), { slow: true })), WAKE_WAIT_MS);
			});
			child = await Promise.race([spawner.ensure(user.id), timeout]).finally(() => clearTimeout(timer));
		} catch (err) {
			const slow = (err as { slow?: boolean }).slow === true;
			if (isApi || !wantsPage) return sendJson(res, slow ? 503 : 502, { error: slow ? "Your Renfy is still waking up. Try again in a moment." : "Your Renfy could not start. Try again in a moment." }, slow ? { "retry-after": "2" } : {});
			return sendHtml(res, 502, errorPage({ title: "Renfy did not start", message: "Your Renfy could not start. Wait a moment, then try again." }));
		}
		proxyRequest(req, res, { port: child.port, secret: child.secret }, { stripCookieNames: [SESSION_COOKIE], clientIp: clientIp(req), proto: protoOf(req) });
	}

	/**
	 * `/@name`, for anyone. Never reads a cookie, never sets one, and answers
	 * the same bytes whoever asks. Every reason for "nothing here" gives the
	 * one same 404.
	 */
	function profileRoute(req: http.IncomingMessage, res: http.ServerResponse, p: string): void {
		const now = Date.now();
		const ipKey = `profile|${clientIp(req)}`;
		if (profileLimiter.recent(ipKey, now) >= PROFILE_MAX_PER_IP) {
			const html = tooManyPage();
			res.writeHead(429, { ...PROFILE_SECURITY, "cache-control": "no-store", "retry-after": "60", "content-length": Buffer.byteLength(html) });
			return void res.end(req.method === "HEAD" ? undefined : html);
		}
		profileLimiter.fail(ipKey, now);
		if (req.method !== "GET" && req.method !== "HEAD") {
			const html = noProfilePage();
			res.writeHead(405, { ...PROFILE_SECURITY, allow: "GET, HEAD", "cache-control": "no-store", "content-length": Buffer.byteLength(html) });
			return void res.end(html);
		}
		let status = 404;
		let html = "";
		let cache = "no-store";
		const checked = p.slice(2).includes("/") ? { ok: false as const } : checkHandle(p.slice(2));
		const owner = checked.ok ? accounts.userByHandle(checked.handle) : null;
		// A person's account decides which folder is read; the handle text is never part of a path.
		const profile =
			checked.ok && owner && !owner.disabled && !owner.profileBlocked
				? readPublicProfile(path.join(spawner.folder(owner.id), "data", "profile", "public.json"), spawner.folder(owner.id))
				: null;
		if (checked.ok && owner && profile) {
			try {
				html = profilePage(profile, dayIn(validTimeZone(owner.timeZone ?? "") ? owner.timeZone : undefined), checked.handle);
				status = 200;
				cache = "public, max-age=300";
			} catch {
				html = "";
			}
		}
		if (status !== 200) html = noProfilePage();
		res.writeHead(status, { ...PROFILE_SECURITY, "cache-control": cache, "content-length": Buffer.byteLength(html) });
		res.end(req.method === "HEAD" ? undefined : html);
	}

	/** `/`, for a visitor who is not signed in: the landing page (or first-time setup when there is no owner yet). */
	function landingRoute(req: http.IncomingMessage, res: http.ServerResponse): void {
		if (!ownerExists()) return redirect(res, 302, "/auth/join");
		sendPublicPage(req, res, landingPage(siteOptions()));
	}

	/** What the public pages need to know about this site. */
	function siteOptions() {
		return { sourceUrl: config.sourceUrl, signups: config.signups, pricing: config.pricing === true, trial: limits.defaultPlan === "trial" };
	}

	/** `/pricing`: only when RENFY_PRICING=on, for anyone. Off, it is an ordinary unknown address. */
	function pricingRoute(req: http.IncomingMessage, res: http.ServerResponse): void {
		if (!ownerExists()) return redirect(res, 302, "/auth/join");
		sendPublicPage(req, res, pricingPage(siteOptions()));
	}

	function sendPublicPage(req: http.IncomingMessage, res: http.ServerResponse, html: string): void {
		res.writeHead(200, {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-cache",
			vary: "Cookie",
			"content-security-policy": LANDING_CSP,
			"x-content-type-options": "nosniff",
			"x-frame-options": "DENY",
			"referrer-policy": "same-origin",
			"content-length": Buffer.byteLength(html),
		});
		res.end(req.method === "HEAD" ? undefined : html);
	}

	/** `/site/<name>`: the landing and sign-in pictures and fonts, for anyone. Only names on the list exist. */
	function siteRoute(req: http.IncomingMessage, res: http.ServerResponse, p: string): void {
		const entry = req.method === "GET" || req.method === "HEAD" ? SITE_FILES.get(p.slice("/site/".length)) : undefined;
		if (!entry) {
			const text = "Not found";
			res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-length": text.length });
			return void res.end(req.method === "HEAD" ? undefined : text);
		}
		res.writeHead(200, { "content-type": entry.type, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff", "content-length": entry.bytes.length });
		res.end(req.method === "HEAD" ? undefined : entry.bytes);
	}

	// ---- the front door ----------------------------------------------------

	const server = http.createServer(async (req, res) => {
		try {
			const url = new URL(req.url ?? "/", "http://gateway");
			const method = req.method ?? "GET";
			const p = url.pathname;
			if (p === "/healthz") return sendJson(res, 200, { ok: true });
			if (p.startsWith("/@")) return profileRoute(req, res, p);
			if (p.startsWith("/site/")) return siteRoute(req, res, p);
			if (p === "/pricing" && config.pricing && (method === "GET" || method === "HEAD")) return pricingRoute(req, res);

			const mutating = !["GET", "HEAD", "OPTIONS"].includes(method);
			if (mutating) {
				const origin = req.headers.origin;
				const crossSite = req.headers["sec-fetch-site"] === "cross-site";
				if ((origin !== undefined && origin !== originOf(req)) || (origin === undefined && crossSite)) {
					if (p.startsWith("/api") || p.startsWith("/hosting-api")) return sendJson(res, 403, { error: "That request came from another site." });
					return sendHtml(res, 403, errorPage({ title: "Request blocked", message: "That request came from another site. Open Renfy directly and try again.", action: { href: "/", label: "Go to Renfy" } }));
				}
			}

			if (p.startsWith("/auth/")) return await authRoute(req, res, url);

			const user = currentUser(req);
			if (!user) {
				if (p === "/" && (method === "GET" || method === "HEAD")) return landingRoute(req, res);
				if (p === "/api" || p.startsWith("/api/") || p.startsWith("/hosting-api") || !(method === "GET" || method === "HEAD")) {
					return sendJson(res, 401, { error: "Sign in to continue." });
				}
				return redirect(res, 302, `/auth/sign-in?next=${encodeURIComponent(p + url.search)}`);
			}
			if (p === "/hosting-api" || p.startsWith("/hosting-api/")) return await apiRoute(req, res, url, user);
			return await toPersonalRenfy(req, res, url, user);
		} catch (err) {
			const status = (err as { status?: number }).status ?? 500;
			if (res.headersSent) return void res.destroy();
			if (status === 500) console.error("[gateway]", err);
			sendJson(res, status, { error: status === 500 ? "Something went wrong. Try again." : (err as Error).message });
		}
	});
	server.requestTimeout = 10 * 60_000;
	server.on("upgrade", (_req, socket) => {
		socket.end("HTTP/1.1 501 Not Implemented\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
	});

	const sweeper = setInterval(() => void spawner.sweep().catch(() => undefined), 60_000);
	sweeper.unref();

	return {
		server,
		spawner,
		/** The one-time code for creating the owner account. Only meaningful until an owner exists. */
		setupCode,
		ownerExists,
		async close(): Promise<void> {
			clearInterval(sweeper);
			server.closeAllConnections();
			await new Promise<void>((resolve) => server.close(() => resolve()));
			await spawner.stopAll();
		},
	};
}

export type Gateway = ReturnType<typeof createGateway>;

/** Reads the environment, checks it, and starts listening. */
export async function main(env: Record<string, string | undefined> = process.env): Promise<Gateway> {
	const ownerEmail = (env.RENFY_OWNER_EMAIL ?? "").trim();
	if (!ownerEmail) {
		throw new Error("Renfy cannot start yet. Set RENFY_OWNER_EMAIL to the email address you will sign up with, then start it again.");
	}
	const signups = (env.RENFY_SIGNUPS ?? "invite") as Signups;
	if (!["invite", "open", "closed"].includes(signups)) throw new Error("RENFY_SIGNUPS must be invite, open or closed.");
	const idle = Number(env.RENFY_IDLE_MINUTES ?? 30);
	const sharedEnv: Record<string, string> = {};
	for (const name of (env.RENFY_SHARED_KEYS ?? "").split(",").map((n) => n.trim()).filter(Boolean)) {
		const value = env[name];
		if (value) sharedEnv[name] = value;
	}
	const num = (name: string, fallback: number): number => {
		const raw = env[name];
		if (raw === undefined || raw.trim() === "") return fallback;
		const n = Number(raw);
		if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number, zero or more.`);
		return n;
	};
	const defaultPlan = planOf(env.RENFY_DEFAULT_PLAN || "trial");
	if (env.RENFY_DEFAULT_PLAN && env.RENFY_DEFAULT_PLAN !== defaultPlan) throw new Error(`RENFY_DEFAULT_PLAN must be one of ${PLANS.join(", ")}.`);
	const limits: Limits = {
		budgets: parseBudgets(env.RENFY_PLAN_BUDGETS),
		trialDays: num("RENFY_TRIAL_DAYS", 7),
		allowedModels: parseAllowedModels(env.RENFY_ALLOWED_MODELS || DEFAULT_ALLOWED_MODELS),
		defaultPlan,
		finishAllowanceUsd: num("RENFY_FINISH_ALLOWANCE_USD", 1),
		sessionGraceMinutes: num("RENFY_SESSION_GRACE_MINUTES", 30),
		unpricedCallUsd: num("RENFY_UNPRICED_CALL_USD", 0.1),
	};
	const setupCode = env.RENFY_SETUP_CODE?.trim() || undefined;
	if (setupCode !== undefined && setupCode.length < 12) {
		throw new Error("RENFY_SETUP_CODE is too short. Use at least 12 characters, or leave it out and Renfy will make one.");
	}
	const gateway = createGateway({
		dataDir: path.resolve(env.RENFY_DATA ?? "./hosting-data"),
		ownerEmail,
		publicUrl: env.RENFY_PUBLIC_URL?.trim() || undefined,
		secret: env.RENFY_SECRET?.trim() || undefined,
		signups,
		appDir: path.resolve(env.RENFY_APP_DIR ?? path.join(import.meta.dirname, "..", ".next", "standalone")),
		idleMinutes: Number.isFinite(idle) && idle > 0 ? idle : 30,
		sharedEnv,
		sourceUrl: env.RENFY_SOURCE_URL?.trim() ?? "",
		pricing: parsePricing(env.RENFY_PRICING) === "on",
		trustProxy: env.RENFY_TRUST_PROXY === "1",
		setupCode,
		limits,
	});
	const port = Number(env.PORT ?? 8080);
	const host = env.HOST ?? "0.0.0.0";
	await new Promise<void>((resolve, reject) => {
		gateway.server.once("error", reject);
		gateway.server.listen(port, host, resolve);
	});
	console.log(`Renfy gateway is listening on ${host}:${port}`);
	// A code the owner chose themselves is not echoed into the log.
	if (!setupCode && !gateway.ownerExists()) console.log(`Renfy setup code (needed once, to create the owner account): ${gateway.setupCode}`);
	const quit = () => void gateway.close().then(() => process.exit(0));
	process.once("SIGTERM", quit);
	process.once("SIGINT", quit);
	return gateway;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
	main().catch((err: Error) => {
		console.error(err.message);
		process.exit(1);
	});
}
