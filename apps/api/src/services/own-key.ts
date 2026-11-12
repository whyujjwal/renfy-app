/**
 * The Own key plan: a learner's Anthropic key, encrypted at rest (AES-256-GCM with ENCRYPTION_KEY),
 * used only on the server, and never sent back in full: the page only ever sees the last four characters.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { ownKeys, subscriptions, type Db } from "@renfy/db";
import type { Env } from "../env.ts";
import type { AppDeps } from "../lib/deps.ts";

export class OwnKeyError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 409 | 422 = 400,
	) {
		super(message);
	}
}

function secret(env: Pick<Env, "ENCRYPTION_KEY">): Buffer {
	if (!env.ENCRYPTION_KEY) throw new OwnKeyError("Saving your own key is not switched on yet.", 409);
	const key = Buffer.from(env.ENCRYPTION_KEY, "base64");
	if (key.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
	return key;
}

export function encryptKey(env: Pick<Env, "ENCRYPTION_KEY">, plain: string): { ciphertext: string; iv: string; tag: string } {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", secret(env), iv);
	const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
	return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

export function decryptKey(env: Pick<Env, "ENCRYPTION_KEY">, row: { ciphertext: string; iv: string; tag: string }): string {
	const decipher = createDecipheriv("aes-256-gcm", secret(env), Buffer.from(row.iv, "base64"));
	decipher.setAuthTag(Buffer.from(row.tag, "base64"));
	return Buffer.concat([decipher.update(Buffer.from(row.ciphertext, "base64")), decipher.final()]).toString("utf8");
}

/** The last four characters shown to the learner, or null when no key is saved. */
export async function ownKeyLast4(db: Db, userId: string): Promise<string | null> {
	const [row] = await db.select({ last4: ownKeys.last4 }).from(ownKeys).where(eq(ownKeys.userId, userId)).limit(1);
	return row?.last4 ?? null;
}

/**
 * The learner's decrypted key, for the tutor and the job runner. Null unless the learner is on the
 * Own key plan and has a key saved that can be read back; a key that cannot be decrypted is treated as absent.
 */
export async function ownKeyFor(db: Db, env: Env, userId: string): Promise<string | null> {
	const [[sub], [row]] = await Promise.all([
		db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1),
		db.select().from(ownKeys).where(eq(ownKeys.userId, userId)).limit(1),
	]);
	if (sub?.plan !== "own_key" || !row) return null;
	try {
		return decryptKey(env, row);
	} catch (err) {
		console.error("[own-key] could not read a saved key:", err instanceof Error ? err.message : err);
		return null;
	}
}

/** One tiny call on the helper model. Anything other than success becomes a calm message. */
async function checkKey(deps: AppDeps, key: string): Promise<void> {
	const make = deps.makeAnthropic;
	if (!make) return; // no way to build a client (tests without a fake): nothing to check against
	try {
		await make(key).messages.create({ model: deps.env.HELPER_MODEL, max_tokens: 1, messages: [{ role: "user", content: "Hi" }] });
	} catch (err) {
		const status = (err as { status?: number }).status;
		if (status === 401 || status === 403) throw new OwnKeyError("That key was not accepted. Check it and try again.", 422);
		if (status === 429) return; // a real key that is busy is still a real key
		throw new OwnKeyError("We could not check that key just now. Please try again in a little while.", 422);
	}
}

export async function saveOwnKey(deps: AppDeps, userId: string, rawKey: string): Promise<void> {
	const key = rawKey.trim();
	if (!/^sk-ant-[A-Za-z0-9_-]{12,}$/.test(key)) {
		throw new OwnKeyError("That does not look like an Anthropic key. It starts with sk-ant-.", 422);
	}
	secret(deps.env); // fail before calling out
	await checkKey(deps, key);
	const enc = encryptKey(deps.env, key);
	const row = { ...enc, last4: key.slice(-4), createdAt: new Date() };
	await deps.db
		.insert(ownKeys)
		.values({ userId, ...row })
		.onConflictDoUpdate({ target: ownKeys.userId, set: row });
}

export async function deleteOwnKey(db: Db, userId: string): Promise<void> {
	await db.delete(ownKeys).where(eq(ownKeys.userId, userId));
}
