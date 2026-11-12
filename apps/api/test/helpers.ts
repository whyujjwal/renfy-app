/**
 * Test harness: a real app on an in-memory PGlite with migrations applied,
 * a clock the test controls, and quick sign-up.
 *
 *   const t = await makeTestApp();
 *   const me = await t.signUp();                       // { headers, userId }
 *   const res = await t.request("/api/v1/me", { headers: me.headers });
 *   await t.json(res)
 */
import { createDb, migrateDb, type DbHandle } from "@renfy/db";
import { createApp } from "../src/app.ts";
import { loadEnv, type Env } from "../src/env.ts";
import type { AnthropicLike, AppDeps, StripeLike } from "../src/lib/deps.ts";

export interface TestOverrides {
	env?: Partial<Env>;
	anthropic?: AnthropicLike;
	makeAnthropic?: AppDeps["makeAnthropic"];
	stripe?: StripeLike;
	/** Where the clock starts. Default 2026-03-10T12:00:00Z. */
	now?: Date;
}

export type RequestInitEx = Omit<RequestInit, "body" | "headers"> & {
	headers?: Record<string, string>;
	/** Sent as JSON with a content-type header. */
	json?: unknown;
	body?: RequestInit["body"];
};

export interface SignedUp {
	/** cookie + origin, ready to pass as `headers` to request(). */
	headers: Record<string, string>;
	userId: string;
	email: string;
}

export const TEST_PASSWORD = "correct horse battery";

export async function makeTestApp(overrides: TestOverrides = {}) {
	const handle: DbHandle = createDb({ memory: true });
	await migrateDb(handle);
	const env = loadEnv({ NODE_ENV: "test", BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234", PRICING: true, ...overrides.env });
	let current = overrides.now ?? new Date("2026-03-10T12:00:00Z");
	const deps: AppDeps = {
		db: handle.db,
		env,
		now: () => current,
		...(overrides.anthropic ? { anthropic: overrides.anthropic } : {}),
		...(overrides.makeAnthropic ? { makeAnthropic: overrides.makeAnthropic } : {}),
		...(overrides.stripe ? { stripe: overrides.stripe } : {}),
	};
	const app = createApp(deps);

	function setNow(date: Date) {
		current = date;
	}

	async function request(path: string, init: RequestInitEx = {}): Promise<Response> {
		const { json, headers, body, ...rest } = init;
		const h: Record<string, string> = { ...headers };
		let payload: RequestInit["body"] | undefined = body;
		if (json !== undefined) {
			payload = JSON.stringify(json);
			h["content-type"] ??= "application/json";
		}
		return app.request(path, { ...rest, headers: h, ...(payload !== undefined ? { body: payload } : {}) });
	}

	let counter = 0;
	async function signUp(email?: string, name = "Test Learner", extra: { timeZone?: string; headers?: Record<string, string> } = {}): Promise<SignedUp> {
		counter++;
		const address = (email ?? `learner${counter}-${crypto.randomUUID().slice(0, 8)}@example.com`).toLowerCase();
		const res = await request("/api/auth/sign-up/email", {
			method: "POST",
			headers: { origin: env.WEB_ORIGIN, ...extra.headers },
			json: { name, email: address, password: TEST_PASSWORD, ...(extra.timeZone ? { timeZone: extra.timeZone } : {}) },
		});
		if (!res.ok) throw new Error(`sign-up failed (${res.status}): ${await res.text()}`);
		const body = (await res.json()) as { user: { id: string } };
		const cookie = res.headers
			.getSetCookie()
			.map((c) => c.split(";")[0]!)
			.join("; ");
		return { headers: { cookie, origin: env.WEB_ORIGIN }, userId: body.user.id, email: address };
	}

	async function json<T = unknown>(res: Response): Promise<T> {
		return (await res.json()) as T;
	}

	return { app, db: handle.db, deps, env, signUp, request, json, setNow, close: () => handle.close() };
}

export type TestApp = Awaited<ReturnType<typeof makeTestApp>>;
