import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { UpdateSettingsBody, type Me } from "@renfy/core/contract";
import {
	chatMessages,
	chatModels,
	chats,
	connectDevices,
	dictationKeys,
	flashcards,
	graphChains,
	graphNodes,
	graphPositions,
	graphSettings,
	graphSources,
	jobMeta,
	learnerFiles,
	learnerSettings,
	learningLog,
	modelConnections,
	modelSlots,
	promptOverrides,
	publicProfiles,
	recallCards,
	searchKeys,
	sectionProgress,
	sectionReviews,
	sharedTrackReports,
	sharedTracks,
	sideQuestions,
	subscriptions,
	trackDesigns,
	tracks,
	user,
	weekReflections,
	workspacePrefs,
	type Db,
} from "@renfy/db";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { track } from "../lib/events.ts";
import { isValidTimeZone } from "../lib/time.ts";
import { entitlement } from "../services/budget.ts";
import { ensureLearnerRows, ownTrackIds, settingsDto } from "../services/learner.ts";

// Paths are relative to /api/v1.
const router = new Hono<AppEnv>();

/** The signed-in learner's Me, read fresh from the database. */
export async function buildMe(deps: AppDeps, userId: string): Promise<Me | null> {
	const { db, env } = deps;
	const now = nowOf(deps);
	await ensureLearnerRows(db, userId, now);
	const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
	if (!u) return null;
	const [[settings], [profile], ent] = await Promise.all([
		db.select().from(learnerSettings).where(eq(learnerSettings.userId, userId)).limit(1),
		db.select().from(publicProfiles).where(eq(publicProfiles.userId, userId)).limit(1),
		entitlement(db, env, userId, now),
	]);
	return {
		user: {
			id: u.id,
			name: u.name,
			email: u.email,
			role: u.role.split(",").includes("admin") ? "admin" : "learner",
			timeZone: isValidTimeZone(u.timeZone) ? u.timeZone : "UTC",
			image: u.image,
		},
		settings: settingsDto(settings),
		onboarded: settings?.onboardedAt != null,
		budget: ent.publicBudget,
		profile: { handle: profile?.handle ?? null, isPublic: profile?.isPublic ?? false },
	};
}

router.get("/me", async (c) => {
	const deps = c.get("deps");
	const me = await buildMe(deps, c.get("user").id);
	if (!me) return jsonError(c, 401, "Sign in to continue");
	return c.json(me);
});

router.patch("/me/settings", validate(UpdateSettingsBody), async (c) => {
	const deps = c.get("deps");
	const { db } = deps;
	const userId = c.get("user").id;
	const body = c.req.valid("json");
	const now = nowOf(deps);

	if (body.timeZone !== undefined && !isValidTimeZone(body.timeZone)) return jsonError(c, 400, "That time zone is not recognised");
	if (body.focusTrackId) {
		const own = await ownTrackIds(db, userId, [body.focusTrackId]);
		if (!own.has(body.focusTrackId)) return jsonError(c, 400, "Pick one of your own tracks");
	}

	await ensureLearnerRows(db, userId, now);
	if (body.name !== undefined || body.timeZone !== undefined) {
		await db
			.update(user)
			.set({
				...(body.name !== undefined ? { name: body.name } : {}),
				...(body.timeZone !== undefined ? { timeZone: body.timeZone } : {}),
				updatedAt: now,
			})
			.where(eq(user.id, userId));
	}
	const { name: _name, timeZone: _timeZone, ...study } = body;
	if (Object.keys(study).length > 0) {
		await db
			.update(learnerSettings)
			.set({ ...study, updatedAt: now })
			.where(eq(learnerSettings.userId, userId));
	}
	return c.json((await buildMe(deps, userId))!);
});

router.delete("/me", async (c) => {
	const { db } = c.get("deps");
	const userId = c.get("user").id;
	await track(db, { userId: null, name: "account_deleted", platform: c.get("platform") });
	await db.delete(user).where(eq(user.id, userId));
	return c.json({ ok: true as const });
});

/**
 * What the learner set up for their own AI, as they see it in Settings: providers, the models they
 * picked, their computers. Never a key, its ciphertext or a device token; a key is named only by its
 * last four characters, as on the screen.
 */
async function ownAiOf(db: Db, userId: string) {
	const [connections, slots, search, pins, dictation, computers] = await Promise.all([
		db.select().from(modelConnections).where(eq(modelConnections.userId, userId)),
		db.select().from(modelSlots).where(eq(modelSlots.userId, userId)),
		db.select({ engine: searchKeys.engine, last4: searchKeys.last4 }).from(searchKeys).where(eq(searchKeys.userId, userId)),
		db.select({ chatId: chatModels.chatId, connectionId: chatModels.connectionId, model: chatModels.model, thinking: chatModels.thinking }).from(chatModels).where(eq(chatModels.userId, userId)),
		db.select({ last4: dictationKeys.last4 }).from(dictationKeys).where(eq(dictationKeys.userId, userId)),
		db.select().from(connectDevices).where(eq(connectDevices.userId, userId)),
	]);
	const slot = slots[0];
	return {
		connections: connections.map((c) => ({
			id: c.id,
			provider: c.provider,
			label: c.label,
			baseUrl: c.baseUrl,
			models: c.models,
			...(c.last4 ? { keyEndsIn: c.last4 } : {}),
			createdAt: c.createdAt,
		})),
		models: slot
			? {
					strong: slot.strongModel ? { connectionId: slot.strongConnectionId, model: slot.strongModel, thinking: slot.strongThinking } : null,
					cheap: slot.cheapModel ? { connectionId: slot.cheapConnectionId, model: slot.cheapModel } : null,
					vision: slot.visionModel ? { connectionId: slot.visionConnectionId, model: slot.visionModel } : null,
				}
			: null,
		chatModels: pins,
		searchKey: search[0] ? { engine: search[0].engine, keyEndsIn: search[0].last4 } : null,
		dictationKey: dictation[0] ? { keyEndsIn: dictation[0].last4 } : null,
		computers: computers.map((d) => ({ id: d.id, name: d.name, createdAt: d.createdAt, lastUsedAt: d.lastUsedAt, revokedAt: d.revokedAt, providers: d.providers })),
	};
}

/** The learner's own data as one JSON document: no passwords, keys, billing ids or usage rows. */
async function exportOf(db: Db, userId: string): Promise<Record<string, unknown>> {
	const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
	const chatRows = await db.select().from(chats).where(eq(chats.userId, userId));
	const chatIds = chatRows.map((r) => r.id);
	const [settings, profile, plan, trackRows, progress, reviews, designs, messages, log, recall, reflections] = await Promise.all([
		db.select().from(learnerSettings).where(eq(learnerSettings.userId, userId)),
		db.select().from(publicProfiles).where(eq(publicProfiles.userId, userId)),
		db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
		db.select().from(tracks).where(eq(tracks.userId, userId)),
		db.select().from(sectionProgress).where(eq(sectionProgress.userId, userId)),
		db.select().from(sectionReviews).where(eq(sectionReviews.userId, userId)),
		db.select().from(trackDesigns).where(eq(trackDesigns.userId, userId)),
		chatIds.length ? db.select().from(chatMessages).where(inArray(chatMessages.chatId, chatIds)).orderBy(chatMessages.chatId, chatMessages.seq) : Promise.resolve([]),
		db.select().from(learningLog).where(eq(learningLog.userId, userId)),
		db.select().from(recallCards).where(eq(recallCards.userId, userId)),
		db.select().from(weekReflections).where(eq(weekReflections.userId, userId)),
	]);
	const [shared, reported, cards, asides, ideas, chains, sources, positions, graphPrefs, files, work, prefs, wording, ownAi] = await Promise.all([
		db.select().from(sharedTracks).where(eq(sharedTracks.userId, userId)),
		db.select().from(sharedTrackReports).where(eq(sharedTrackReports.userId, userId)),
		db.select().from(flashcards).where(eq(flashcards.userId, userId)),
		db.select().from(sideQuestions).where(eq(sideQuestions.userId, userId)),
		db.select().from(graphNodes).where(eq(graphNodes.userId, userId)),
		db.select().from(graphChains).where(eq(graphChains.userId, userId)),
		db.select().from(graphSources).where(eq(graphSources.userId, userId)),
		db.select().from(graphPositions).where(eq(graphPositions.userId, userId)),
		db.select().from(graphSettings).where(eq(graphSettings.userId, userId)),
		// A file's contents are not put in this document (a learner may keep up to 200 MB of them): its name, kind and size are.
		db
			.select({ id: learnerFiles.id, name: learnerFiles.name, mime: learnerFiles.mime, kind: learnerFiles.kind, size: learnerFiles.size, width: learnerFiles.width, height: learnerFiles.height, pageCount: learnerFiles.pageCount, createdAt: learnerFiles.createdAt })
			.from(learnerFiles)
			.where(eq(learnerFiles.userId, userId)),
		db.select().from(jobMeta).where(eq(jobMeta.userId, userId)),
		db.select().from(workspacePrefs).where(eq(workspacePrefs.userId, userId)),
		db.select().from(promptOverrides).where(eq(promptOverrides.userId, userId)),
		ownAiOf(db, userId),
	]);
	const pref = prefs[0];
	const p = plan[0];
	return {
		exportedAt: new Date().toISOString(),
		account: u ? { id: u.id, name: u.name, email: u.email, timeZone: u.timeZone, createdAt: u.createdAt } : null,
		settings: settings[0] ?? null,
		profile: profile[0] ?? null,
		plan: p ? { plan: p.plan, interval: p.interval, status: p.status, startedAt: p.startedAt } : null,
		tracks: trackRows,
		sharedTracks: shared,
		sharedTrackReports: reported,
		sectionProgress: progress,
		sectionReviews: reviews,
		trackDesigns: designs,
		chats: chatRows,
		chatMessages: messages,
		learningLog: log,
		recallCards: recall,
		weekReflections: reflections,
		flashcards: cards,
		sideQuestions: asides,
		graph: { settings: graphPrefs[0] ?? null, ideas, arguments: chains, sources, positions: positions[0]?.positions ?? null },
		files,
		backgroundWork: work,
		preferences: pref ? { keymap: pref.keymap, appearance: pref.appearance, dictationLanguage: pref.dictationLanguage, updatedAt: pref.updatedAt } : null,
		tutorWording: wording.map((w) => ({ segment: w.segment, body: w.body, enabled: w.enabled, updatedAt: w.updatedAt })),
		ownAi,
	};
}

router.get("/me/export", async (c) => {
	const data = await exportOf(c.get("deps").db, c.get("user").id);
	c.header("content-disposition", 'attachment; filename="renfy-export.json"');
	return c.json(data);
});

export default router;
