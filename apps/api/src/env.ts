/**
 * Every setting the API reads, parsed once from process.env.
 * Tests build their own with loadEnv({ ... }).
 */
import { parseBudgets } from "@renfy/core/plans";

export type SignupMode = "open" | "invite" | "closed";

export interface Env {
	NODE_ENV: string;
	PORT: number;
	DATABASE_URL?: string;
	PGLITE_DIR?: string;
	BETTER_AUTH_SECRET: string;
	BETTER_AUTH_URL: string;
	WEB_ORIGIN: string;
	ADMIN_ORIGIN: string;
	ADMIN_EMAILS: string[];
	SIGNUPS: SignupMode;
	/** Off (the default): Renfy is free for every learner, with no trial, plans or billing. On: the free trial, paid plans and billing screens. */
	PRICING: boolean;
	ANTHROPIC_API_KEY?: string;
	TUTOR_MODEL: string;
	HELPER_MODEL: string;
	TUTOR_EFFORT: string;
	STRIPE_SECRET_KEY?: string;
	STRIPE_WEBHOOK_SECRET?: string;
	/** e.g. { "steady:month": "price_..." } */
	STRIPE_PRICES: Record<string, string>;
	/** 32 bytes, base64. Has a development default; unset in production means own keys are off. */
	ENCRYPTION_KEY?: string;
	RESEND_API_KEY?: string;
	EMAIL_FROM: string;
	/**
	 * Ask a new account to confirm its email before it can sign in, so made-up addresses cannot
	 * use trial tutoring. On by itself once RESEND_API_KEY is set (a link that only reaches the
	 * server log would lock everyone out); CONFIRM_EMAIL=on or off forces it.
	 */
	CONFIRM_EMAIL: boolean;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
	/** AI dollars per period by plan: trial, steady, daily, free. */
	PLAN_BUDGETS: Record<string, number>;
	TRIAL_DAYS: number;
	FINISH_ALLOWANCE_USD: number;
	SESSION_GRACE_MINUTES: number;
	SOURCE_URL?: string;
}

const DEV_SECRET = "renfy-development-secret-change-me-before-production";
// 32 zero-ish bytes, base64: only for development and tests.
const DEV_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

function text(source: NodeJS.ProcessEnv, name: string): string | undefined {
	const v = source[name]?.trim();
	return v ? v : undefined;
}

function number(source: NodeJS.ProcessEnv, name: string, fallback: number): number {
	const v = text(source, name);
	if (v === undefined) return fallback;
	const n = Number(v);
	if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number, got "${v}".`);
	return n;
}

function flag(source: NodeJS.ProcessEnv, name: string, fallback: boolean): boolean {
	const v = text(source, name)?.toLowerCase();
	if (v === undefined) return fallback;
	return !["0", "false", "off", "no"].includes(v);
}

function origin(value: string): string {
	return value.replace(/\/+$/, "");
}

export function loadEnv(overrides: Partial<Env> = {}, source: NodeJS.ProcessEnv = process.env): Env {
	const nodeEnv = text(source, "NODE_ENV") ?? "development";
	const quiet = nodeEnv === "test";

	let secret = text(source, "BETTER_AUTH_SECRET");
	if (!secret) {
		if (nodeEnv === "production") throw new Error("BETTER_AUTH_SECRET must be set in production.");
		if (!quiet && overrides.BETTER_AUTH_SECRET === undefined) console.warn("[env] BETTER_AUTH_SECRET is not set: using an insecure development secret.");
		secret = DEV_SECRET;
	}

	let encryptionKey = text(source, "ENCRYPTION_KEY");
	if (!encryptionKey && nodeEnv !== "production") {
		if (!quiet && overrides.ENCRYPTION_KEY === undefined) console.warn("[env] ENCRYPTION_KEY is not set: using an insecure development key.");
		encryptionKey = DEV_ENCRYPTION_KEY;
	}

	const signups = (text(source, "SIGNUPS") ?? "open").toLowerCase();
	if (signups !== "open" && signups !== "invite" && signups !== "closed") throw new Error('SIGNUPS must be "open", "invite" or "closed".');

	let prices: Record<string, string> = {};
	const pricesText = text(source, "STRIPE_PRICES");
	if (pricesText) {
		try {
			const parsed = JSON.parse(pricesText) as unknown;
			if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
			prices = Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === "string"));
		} catch {
			throw new Error('STRIPE_PRICES must be JSON like {"steady:month":"price_123"}.');
		}
	}

	let budgets: Record<string, number>;
	try {
		budgets = parseBudgets(text(source, "PLAN_BUDGETS"));
	} catch (e) {
		throw new Error((e as Error).message.replace("RENFY_PLAN_BUDGETS", "PLAN_BUDGETS"));
	}

	const resendKey = text(source, "RESEND_API_KEY");

	const env: Env = {
		NODE_ENV: nodeEnv,
		PORT: number(source, "PORT", 4000),
		DATABASE_URL: text(source, "DATABASE_URL"),
		PGLITE_DIR: text(source, "PGLITE_DIR"),
		BETTER_AUTH_SECRET: secret,
		BETTER_AUTH_URL: origin(text(source, "BETTER_AUTH_URL") ?? "http://localhost:4000"),
		WEB_ORIGIN: origin(text(source, "WEB_ORIGIN") ?? "http://localhost:3000"),
		ADMIN_ORIGIN: origin(text(source, "ADMIN_ORIGIN") ?? "http://localhost:3001"),
		ADMIN_EMAILS: (text(source, "ADMIN_EMAILS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
		SIGNUPS: signups,
		PRICING: flag(source, "PRICING", false),
		ANTHROPIC_API_KEY: text(source, "ANTHROPIC_API_KEY"),
		TUTOR_MODEL: text(source, "TUTOR_MODEL") ?? "claude-sonnet-5-5",
		HELPER_MODEL: text(source, "HELPER_MODEL") ?? "claude-haiku-5-5",
		TUTOR_EFFORT: text(source, "TUTOR_EFFORT") ?? "medium",
		STRIPE_SECRET_KEY: text(source, "STRIPE_SECRET_KEY"),
		STRIPE_WEBHOOK_SECRET: text(source, "STRIPE_WEBHOOK_SECRET"),
		STRIPE_PRICES: prices,
		ENCRYPTION_KEY: encryptionKey,
		RESEND_API_KEY: resendKey,
		EMAIL_FROM: text(source, "EMAIL_FROM") ?? "Renfy <onboarding@resend.dev>",
		CONFIRM_EMAIL: flag(source, "CONFIRM_EMAIL", resendKey !== undefined),
		GOOGLE_CLIENT_ID: text(source, "GOOGLE_CLIENT_ID"),
		GOOGLE_CLIENT_SECRET: text(source, "GOOGLE_CLIENT_SECRET"),
		PLAN_BUDGETS: budgets,
		TRIAL_DAYS: number(source, "TRIAL_DAYS", 7),
		FINISH_ALLOWANCE_USD: number(source, "FINISH_ALLOWANCE_USD", 1),
		SESSION_GRACE_MINUTES: number(source, "SESSION_GRACE_MINUTES", 30),
		SOURCE_URL: text(source, "SOURCE_URL"),
	};
	return { ...env, ...overrides };
}

/** The process-wide settings. Read once, when first imported. */
export const env: Env = loadEnv();
