/**
 * The tutor's note, the server's half. The learner asks for it; it is never written on its own. It is one
 * helper-model call, made inside the request exactly the way `generateCards` makes cards: rate limit,
 * budget, client choice, one call, usage recorded. The model is given facts (`noteFacts` in @renfy/core),
 * never a conversation. The reply is cleaned by `parseNote` before it is stored and again when published.
 */
import { eq } from "drizzle-orm";
import type { ProfilePage } from "@renfy/core/contract";
import { enoughForNote, noteFacts, notePrompt, parseNote } from "@renfy/core/profile-note";
import { publicProfiles, type Db } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { admit } from "./budget.ts";
import { ensureLearnerRows } from "./learner.ts";
import { recordUsage } from "./metering.ts";
import { showInputOf } from "./profile-show.ts";
import { pageOf, profileSettingsOf, profileViewOf, studyContext } from "./reflect.ts";
import { chooseClient, TutorError } from "./tutor/runner.ts";

const NOTES_PER_DAY = 5;
const NOTE_TIMEOUT_MS = 45_000;

/** Write (or write again) the learner's note and return their profile page. Throws a TutorError the route turns into a reply. */
export async function writeProfileNote(deps: AppDeps, userId: string, webOrigin: string): Promise<ProfilePage> {
	const { db, env } = deps;
	const now = nowOf(deps);
	await ensureLearnerRows(db, userId, now);
	const ctx = await studyContext(db, userId, now);
	const settings = profileSettingsOf(ctx.state.profile);
	const { input } = await showInputOf(db, ctx, settings, profileViewOf(ctx));
	const facts = noteFacts(input);
	if (!enoughForNote(facts)) throw new TutorError(400, "Study a little more first: the tutor needs a few sessions to write from.");

	// Asked before the day's count: with no tutor to ask, a press must not use up one of the five.
	const choice = await chooseClient(deps, userId);
	if (choice.simulated) throw new TutorError(503, "The tutor's note needs the AI tutor, which is not available right now.");

	if (!(await rateLimit(db, `note:${userId}`, NOTES_PER_DAY, 86_400, now))) {
		throw new TutorError(429, "You have rewritten your note several times today. Try again tomorrow.");
	}
	const admission = await admit(db, env, userId, "note", {}, now);
	if (!admission.ok) throw new TutorError(402, admission.notice.title, { code: admission.code, notice: admission.notice });

	const prompt = notePrompt(facts);
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), NOTE_TIMEOUT_MS);
	let reply;
	try {
		// The learner's helper model: their own one on "Your own AI", Renfy's otherwise.
		reply = await choice.helper.complete({
			model: choice.helperName,
			maxTokens: 600,
			system: prompt.system,
			messages: [{ role: "user", content: [{ type: "text", text: prompt.user }] }],
			signal: controller.signal,
		});
	} catch (err) {
		console.error("[note] could not write the note:", err instanceof Error ? err.message : err);
		throw new TutorError(503, "The tutor could not write your note just now. Try again in a moment.");
	} finally {
		clearTimeout(timer);
	}
	await recordUsage(db, { userId, work: "note", model: reply.model || choice.helperName, usage: reply.usage ?? {}, ownKey: choice.ownKey, now, env }).catch(() => undefined);

	const paragraphs = parseNote(reply.text);
	if (!paragraphs) throw new TutorError(503, "The tutor could not write your note just now. Try again in a moment.");
	await db
		.update(publicProfiles)
		.set({ note: paragraphs.join("\n\n"), noteAt: now, noteSessions: facts.sessions, updatedAt: now })
		.where(eq(publicProfiles.userId, userId));
	return pageOf(db, await studyContext(db, userId, now), webOrigin);
}

/** Take the note away: the text, its date and the switch. */
export async function removeProfileNote(db: Db, userId: string, now: Date, webOrigin: string): Promise<ProfilePage> {
	await ensureLearnerRows(db, userId, now);
	await db
		.update(publicProfiles)
		.set({ note: "", noteAt: null, noteSessions: 0, showNote: false, updatedAt: now })
		.where(eq(publicProfiles.userId, userId));
	return pageOf(db, await studyContext(db, userId, now), webOrigin);
}
