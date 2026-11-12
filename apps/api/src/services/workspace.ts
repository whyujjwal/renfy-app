/**
 * Workspace services: a learner's saved shortcuts and appearance, the dictation key and token, and the tutor's
 * instruction fragments in the learner's own wording. Everything is scoped to one learner id.
 */
import { and, eq } from "drizzle-orm";
import { cleanAppearance, DEFAULT_APPEARANCE, parseThemeFile } from "@renfy/core/appearance";
import type { TutorAgent } from "@renfy/core/contract";
import { isDictationLanguage } from "@renfy/core/dictation";
import { cleanKeymap, type KeymapOverrides } from "@renfy/core/keyboard";
import { PROMPT_MAX, type DictationToken, type DictationView, type PromptsView, type UpdateWorkspaceBody, type WorkspacePrefs } from "@renfy/core/workspace";
import { dictationKeys, promptOverrides, workspacePrefs, type Db } from "@renfy/db";
import type { Env } from "../env.ts";
import { composePrompt, promptFragments } from "./tutor/prompts.ts";
import { decryptKey, encryptKey, OwnKeyError } from "./own-key.ts";

export class WorkspaceError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 404 | 409 | 422 | 429 | 502 = 400,
	) {
		super(message);
	}
}

// ------------------------------------------------------------------ shortcuts, appearance, language

function prefsOf(row: typeof workspacePrefs.$inferSelect | undefined): WorkspacePrefs {
	if (!row) return { keymap: {}, appearance: DEFAULT_APPEARANCE, dictationLanguage: "en" };
	const cleaned = cleanKeymap(row.keymap ?? {});
	return {
		// A saved map that no longer validates (a shortcut was renamed) falls back to the defaults rather than failing.
		keymap: cleaned.ok ? cleaned.overrides : {},
		appearance: cleanAppearance(row.appearance),
		dictationLanguage: isDictationLanguage(row.dictationLanguage) ? row.dictationLanguage : "en",
	};
}

export async function loadPrefs(db: Db, userId: string): Promise<WorkspacePrefs> {
	const [row] = await db.select().from(workspacePrefs).where(eq(workspacePrefs.userId, userId)).limit(1);
	return prefsOf(row);
}

/** Save the parts that were sent, each whole. A bad part saves nothing at all. */
export async function savePrefs(db: Db, userId: string, body: UpdateWorkspaceBody, now: Date): Promise<WorkspacePrefs> {
	const set: Partial<typeof workspacePrefs.$inferInsert> = {};
	if (body.keymap !== undefined) {
		const cleaned = cleanKeymap(body.keymap);
		if (!cleaned.ok) throw new WorkspaceError(cleaned.error, 400);
		set.keymap = cleaned.overrides as Record<string, string>;
	}
	if (body.appearance !== undefined) {
		const a = body.appearance;
		if (a.customTheme !== null && a.customTheme !== undefined) {
			const parsed = parseThemeFile(JSON.stringify(a.customTheme));
			if (!parsed.ok) throw new WorkspaceError(parsed.error, 400);
		}
		for (const key of ["background", "bold", "italic"] as const) {
			const v = a[key];
			if (v !== null && cleanAppearance({ [key]: v })[key] === null) throw new WorkspaceError(`The ${key === "background" ? "background" : key} color must be a hex color such as #1e1e2e.`, 400);
		}
		set.appearance = cleanAppearance(a) as unknown as Record<string, unknown>;
	}
	if (body.dictationLanguage !== undefined) {
		if (!isDictationLanguage(body.dictationLanguage)) throw new WorkspaceError("Dictation does not hear that language.", 400);
		set.dictationLanguage = body.dictationLanguage;
	}
	if (Object.keys(set).length > 0) {
		await db
			.insert(workspacePrefs)
			.values({ userId, ...set, updatedAt: now })
			.onConflictDoUpdate({ target: workspacePrefs.userId, set: { ...set, updatedAt: now } });
	}
	return loadPrefs(db, userId);
}

// ------------------------------------------------------------------ dictation

const GRANT_URL = "https://api.deepgram.com/v1/auth/grant";
export const TOKEN_TTL_SECONDS = 300;

export async function dictationView(db: Db, userId: string): Promise<DictationView> {
	const [[row], prefs] = await Promise.all([db.select({ last4: dictationKeys.last4 }).from(dictationKeys).where(eq(dictationKeys.userId, userId)).limit(1), loadPrefs(db, userId)]);
	return { saved: !!row, last4: row?.last4 ?? null, language: prefs.dictationLanguage };
}

/** Ask Deepgram for a token with this key. Throws a WorkspaceError in the learner's words; never includes the key. */
async function grantToken(key: string): Promise<string> {
	let res: Response;
	try {
		res = await fetch(GRANT_URL, {
			method: "POST",
			headers: { authorization: `Token ${key}`, "content-type": "application/json" },
			body: JSON.stringify({ ttl_seconds: TOKEN_TTL_SECONDS }),
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		throw new WorkspaceError("We could not reach the speech service just now. Please try again in a little while.", 502);
	}
	if (res.status === 401 || res.status === 403) {
		throw new WorkspaceError("The speech service did not accept that key. Check it, and make sure it has at least Member permission.", 422);
	}
	if (!res.ok) throw new WorkspaceError("The speech service could not make a token just now. Please try again in a little while.", 502);
	const data = (await res.json().catch(() => ({}))) as { access_token?: string };
	if (!data.access_token) throw new WorkspaceError("The speech service could not make a token just now. Please try again in a little while.", 502);
	return data.access_token;
}

export async function saveDictationKey(db: Db, env: Env, userId: string, rawKey: string): Promise<void> {
	const key = rawKey.trim();
	if (!/^[A-Za-z0-9_.-]{16,200}$/.test(key)) throw new WorkspaceError("That does not look like a Deepgram key. Copy it again from the Deepgram console.", 422);
	let enc: ReturnType<typeof encryptKey>;
	try {
		enc = encryptKey(env, key); // fail before calling out
	} catch (err) {
		if (err instanceof OwnKeyError) throw new WorkspaceError("Saving a key is not switched on yet.", 409);
		throw err;
	}
	try {
		await grantToken(key);
	} catch (err) {
		// A refusal when saving is the learner's to fix; an outage is a plain retry.
		if (err instanceof WorkspaceError && err.status === 502) throw new WorkspaceError(err.message, 422);
		throw err;
	}
	const row = { ...enc, last4: key.slice(-4), createdAt: new Date() };
	await db
		.insert(dictationKeys)
		.values({ userId, ...row })
		.onConflictDoUpdate({ target: dictationKeys.userId, set: row });
}

export async function deleteDictationKey(db: Db, userId: string): Promise<void> {
	await db.delete(dictationKeys).where(eq(dictationKeys.userId, userId));
}

/** A short-lived token from the learner's own saved key. The key itself never leaves this function. */
export async function mintDictationToken(db: Db, env: Env, userId: string): Promise<DictationToken> {
	const [row] = await db.select().from(dictationKeys).where(eq(dictationKeys.userId, userId)).limit(1);
	if (!row) throw new WorkspaceError("Add your speech key in Settings, under Dictation, to use dictation.", 409);
	let key: string;
	try {
		key = decryptKey(env, row);
	} catch {
		console.error("[dictation] could not read a saved key for a learner");
		throw new WorkspaceError("Your saved speech key could not be read. Save it again in Settings, under Dictation.", 409);
	}
	const token = await grantToken(key).catch((err) => {
		// A key that worked when saved and is refused now needs the learner's attention, not a retry.
		if (err instanceof WorkspaceError && err.status === 422) throw new WorkspaceError("The speech service no longer accepts your key. Save a new one in Settings, under Dictation.", 409);
		throw err;
	});
	return { token, expiresIn: TOKEN_TTL_SECONDS };
}

// ------------------------------------------------------------------ the tutor's instructions

/** The learner's switched-on overrides, by fragment key. */
export async function activeOverrides(db: Db, userId: string): Promise<Map<string, string>> {
	const rows = await db.select().from(promptOverrides).where(and(eq(promptOverrides.userId, userId), eq(promptOverrides.enabled, true)));
	return new Map(rows.map((r) => [r.segment, r.body]));
}

/** The system prompt for this learner's session: the defaults, with their own wording where they have set it. */
export async function effectivePrompt(db: Db, userId: string, agent: TutorAgent): Promise<string> {
	return composePrompt(agent, await activeOverrides(db, userId));
}

export async function promptsView(db: Db, userId: string): Promise<PromptsView> {
	const rows = await db.select().from(promptOverrides).where(eq(promptOverrides.userId, userId));
	const mine = new Map(rows.map((r) => [r.segment, r]));
	return {
		segments: promptFragments().map((f) => {
			const o = mine.get(f.key);
			return { key: f.key, title: f.title, agents: f.agents, text: f.text, override: o?.body ?? null, enabled: o?.enabled ?? false };
		}),
	};
}

export function isFragment(key: string): boolean {
	return promptFragments().some((f) => f.key === key);
}

export async function savePrompt(db: Db, userId: string, key: string, text: string, enabled: boolean | undefined, now: Date): Promise<void> {
	if (!isFragment(key)) throw new WorkspaceError("There is no such instruction.", 404);
	if (text.length > PROMPT_MAX) throw new WorkspaceError(`Keep it to ${PROMPT_MAX.toLocaleString("en")} characters or fewer.`, 400);
	const set = { body: text, ...(enabled !== undefined ? { enabled } : {}), updatedAt: now };
	await db
		.insert(promptOverrides)
		.values({ userId, segment: key, enabled: enabled ?? true, body: text, updatedAt: now })
		.onConflictDoUpdate({ target: [promptOverrides.userId, promptOverrides.segment], set });
}

export async function resetPrompt(db: Db, userId: string, key: string): Promise<void> {
	if (!isFragment(key)) throw new WorkspaceError("There is no such instruction.", 404);
	await db.delete(promptOverrides).where(and(eq(promptOverrides.userId, userId), eq(promptOverrides.segment, key)));
}

export type { KeymapOverrides };
