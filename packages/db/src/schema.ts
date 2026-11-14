/**
 * The whole Renfy database. One row per thing a learner did or owns; derived
 * numbers (review step, due dates, strength, streaks, week totals) are never
 * stored, they are computed by @renfy/core from these facts.
 *
 * Auth tables follow Better Auth's core schema plus its admin plugin
 * (role, banned, impersonatedBy). Everything else is keyed by user_id and
 * deleted with the user.
 */
import { sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	bigserial,
	boolean,
	customType,
	index,
	integer,
	jsonb,
	numeric,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

// ---------------------------------------------------------------- auth

export const user = pgTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").notNull().default(false),
	image: text("image"),
	createdAt: created(),
	updatedAt: updated(),
	/** "learner" or "admin" (Better Auth admin plugin). */
	role: text("role").notNull().default("learner"),
	banned: boolean("banned").default(false),
	banReason: text("ban_reason"),
	banExpires: ts("ban_expires"),
	/** IANA zone; decides what "today" means for this learner. */
	timeZone: text("time_zone").notNull().default("UTC"),
});

export const session = pgTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: ts("expires_at").notNull(),
		token: text("token").notNull().unique(),
		createdAt: created(),
		updatedAt: updated(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		impersonatedBy: text("impersonated_by"),
	},
	(t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: ts("access_token_expires_at"),
		refreshTokenExpiresAt: ts("refresh_token_expires_at"),
		scope: text("scope"),
		password: text("password"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: ts("expires_at").notNull(),
	createdAt: created(),
	updatedAt: updated(),
});

// ---------------------------------------------------------------- learner settings and profile

/** One row per learner: study settings (core's StudySettings) and onboarding. */
export const learnerSettings = pgTable("learner_settings", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** 15, 30, 45 or 60. */
	workoutMinutes: integer("workout_minutes").notNull().default(30),
	/** 2, 3, 5, 7, 10 or 15. */
	weeklyHours: integer("weekly_hours").notNull().default(5),
	reviewsEnabled: boolean("reviews_enabled").notNull().default(true),
	focusTrackId: text("focus_track_id"),
	/** "light", "dark" or "system". */
	theme: text("theme").notNull().default("system"),
	onboardedAt: ts("onboarded_at"),
	updatedAt: updated(),
});

/** The public profile switch and what it shows (core's ProfileSettings). */
export const publicProfiles = pgTable("public_profiles", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** 3-30 of a-z 0-9 and inner hyphens; unique; null until claimed. */
	handle: text("handle").unique(),
	displayName: text("display_name").notNull().default(""),
	bio: text("bio").notNull().default(""),
	isPublic: boolean("is_public").notNull().default(false),
	/** ProfileBlock[]: numbers | days | shelf | graph | topics | takeaways | problems | papers | authored | lately (older rows may hold tracks | map | calendar | calibration; core maps them on read) */
	hiddenBlocks: jsonb("hidden_blocks").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
	hiddenTrackIds: jsonb("hidden_track_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
	/** `${trackId}:${sectionKey}` takeaways shared on the profile. */
	sharedTakeaways: jsonb("shared_takeaways").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
	/** Set by an admin; the page then reads "No profile here". */
	blocked: boolean("blocked").notNull().default(false),
	/** The key the profile picture is drawn from; "" until the first time the profile is built. */
	avatar: text("avatar").notNull().default(""),
	/** Up to three https addresses, each at most 200 characters. */
	links: jsonb("links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
	/** The one argument (graph chain id) the learner chose to show, or null. */
	argumentId: text("argument_id"),
	/** What the header sits on: plain | paper | sky | glass (core's ProfileBackdrop). */
	backdrop: text("backdrop").notNull().default("plain"),
	/** The tutor's note: paragraphs joined by a blank line; "" when none is written. */
	note: text("note").notNull().default(""),
	/** When the note was written, or null. */
	noteAt: ts("note_at"),
	/** How many sessions the learner had when it was written. */
	noteSessions: integer("note_sessions").notNull().default(0),
	/** The learner chose to show the note on their page. */
	showNote: boolean("show_note").notNull().default(false),
	updatedAt: updated(),
});

// ---------------------------------------------------------------- tracks and progress

/**
 * A learner's track. `definition` is core's CourseDefinition (sections and
 * materials) exactly as the pure logic expects it; library tracks are deep
 * copies of a library template, designed and imported tracks are written once.
 */
export const tracks = pgTable(
	"tracks",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Short prefix such as "LINALG"; unique per learner. */
		code: text("code").notNull(),
		title: text("title").notNull(),
		/** "library" | "designed" | "imported" */
		origin: text("origin").notNull(),
		libraryId: text("library_id"),
		/** The community track this was added from. Null if the learner made it or the shared track is gone. */
		sharedId: text("shared_id").references((): AnyPgColumn => sharedTracks.id, { onDelete: "set null" }),
		definition: jsonb("definition").$type<Record<string, unknown>>().notNull(),
		archivedAt: ts("archived_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [
		uniqueIndex("tracks_user_code_idx").on(t.userId, t.code),
		index("tracks_user_idx").on(t.userId),
		index("tracks_shared_idx").on(t.sharedId),
	],
);

/**
 * A track a learner shared with the community. Each row is one version sent for review: the first has
 * `lineage` = its own id, later ones carry the same `lineage`. `snapshot` is a CourseDefinition without
 * anything personal and is never changed after it is stored. Deleted with the author; learners' copies stay
 * (their `tracks.shared_id` is cleared).
 */
export const sharedTracks = pgTable(
	"shared_tracks",
	{
		id: text("id").primaryKey(),
		lineage: text("lineage").notNull(),
		version: integer("version").notNull().default(1),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** The author's own track it was made from; a plain id, since the author may delete that track. */
		sourceTrackId: text("source_track_id"),
		title: text("title").notNull(),
		description: text("description").notNull(),
		snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
		sections: integer("sections").notNull(),
		hours: integer("hours").notNull(),
		/** "pending" | "approved" | "rejected" | "withdrawn" | "taken_down" | "superseded" */
		status: text("status").notNull().default("pending"),
		/** The owner's reason for "rejected" and "taken_down". */
		reason: text("reason"),
		decidedBy: text("decided_by").references(() => user.id, { onDelete: "set null" }),
		decidedAt: ts("decided_at"),
		createdAt: created(),
	},
	(t) => [
		uniqueIndex("shared_tracks_lineage_version_idx").on(t.lineage, t.version),
		index("shared_tracks_user_idx").on(t.userId),
		index("shared_tracks_status_created_idx").on(t.status, t.createdAt),
	],
);

/** A learner's report of a community track: once per learner per share, whatever its version. */
export const sharedTrackReports = pgTable(
	"shared_track_reports",
	{
		id: text("id").primaryKey(),
		sharedId: text("shared_id")
			.notNull()
			.references(() => sharedTracks.id, { onDelete: "cascade" }),
		lineage: text("lineage").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		reason: text("reason").notNull(),
		createdAt: created(),
	},
	(t) => [uniqueIndex("shared_track_reports_user_lineage_idx").on(t.userId, t.lineage), index("shared_track_reports_shared_idx").on(t.sharedId)],
);

/** Done state and takeaway of one section (a lesson or a problem). */
export const sectionProgress = pgTable(
	"section_progress",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		trackId: text("track_id")
			.notNull()
			.references(() => tracks.id, { onDelete: "cascade" }),
		/** The section id inside the definition, e.g. "1.3". */
		sectionKey: text("section_key").notNull(),
		/** Null with done=true means "imported as already done" (no review schedule). */
		done: boolean("done").notNull().default(false),
		doneAt: ts("done_at"),
		takeaway: text("takeaway"),
		takeawayAt: ts("takeaway_at"),
		updatedAt: updated(),
	},
	(t) => [primaryKey({ columns: [t.trackId, t.sectionKey] }), index("section_progress_user_idx").on(t.userId)],
);

/** One spaced review of one section (core's ReviewResult, one row per review). */
export const sectionReviews = pgTable(
	"section_reviews",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		trackId: text("track_id")
			.notNull()
			.references(() => tracks.id, { onDelete: "cascade" }),
		sectionKey: text("section_key").notNull(),
		chatId: text("chat_id"),
		startedAt: ts("started_at").notNull().defaultNow(),
		/** 1 not sure, 2 fairly sure, 3 very sure; null if skipped. */
		sure: integer("sure"),
		/** "got" | "shaky" | "lost"; set once by the judge, never changed. */
		verdict: text("verdict"),
		note: text("note"),
		/** Started before it was due; does not move the ladder. */
		early: boolean("early").notNull().default(false),
	},
	(t) => [index("section_reviews_track_idx").on(t.trackId, t.sectionKey), index("section_reviews_user_idx").on(t.userId)],
);

/** Track designs the tutor researches for a goal (core's CourseDesign record). */
export const trackDesigns = pgTable(
	"track_designs",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** "running" | "ready" | "error" | "cancelled" | "accepted" */
		status: text("status").notNull(),
		input: jsonb("input").$type<Record<string, unknown>>().notNull(),
		reviseTrackId: text("revise_track_id"),
		feedback: text("feedback"),
		activity: jsonb("activity").$type<Array<{ at: string; text: string }>>().notNull().default(sql`'[]'::jsonb`),
		plan: jsonb("plan").$type<Record<string, unknown>>(),
		error: text("error"),
		trackId: text("track_id"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("track_designs_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------- tutor conversations

/**
 * A conversation with the tutor. `purpose` says why it exists; `agent` is who
 * is talking now (the prober hands over to the teacher once).
 */
export const chats = pgTable(
	"chats",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		trackId: text("track_id").references(() => tracks.id, { onDelete: "set null" }),
		sectionKey: text("section_key"),
		/** "lesson" | "review" | "workout" | "free" */
		purpose: text("purpose").notNull(),
		/** "prober" | "teacher" | "practitioner" */
		agent: text("agent").notNull(),
		title: text("title").notNull(),
		/** The teacher's plan: { mermaid, nodes: [{id, title}], current?: nodeId }. */
		plan: jsonb("plan").$type<Record<string, unknown>>(),
		/** True while a turn is being generated; one turn at a time per chat. */
		running: boolean("running").notNull().default(false),
		runningSince: ts("running_since"),
		lastLearnerAt: ts("last_learner_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("chats_user_updated_idx").on(t.userId, t.updatedAt), index("chats_section_idx").on(t.trackId, t.sectionKey)],
);

/**
 * The transcript, one Anthropic message per row, in order. `content` is the
 * Anthropic content-block array exactly as sent/received (so the history can
 * be replayed to the API unchanged); `meta` carries Renfy-only facts such as a
 * graded answer or the learner's confidence.
 */
export const chatMessages = pgTable(
	"chat_messages",
	{
		id: text("id").primaryKey(),
		chatId: text("chat_id")
			.notNull()
			.references(() => chats.id, { onDelete: "cascade" }),
		seq: integer("seq").notNull(),
		/** "user" | "assistant" */
		role: text("role").notNull(),
		content: jsonb("content").$type<unknown[]>().notNull(),
		meta: jsonb("meta").$type<Record<string, unknown>>(),
		createdAt: created(),
	},
	(t) => [uniqueIndex("chat_messages_seq_idx").on(t.chatId, t.seq)],
);

// ---------------------------------------------------------------- log, recall, reflections

/** Study done outside Renfy, and recall drills (core's LogEntry). */
export const learningLog = pgTable(
	"learning_log",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		at: ts("at").notNull().defaultNow(),
		/** The learner's local day, YYYY-MM-DD. */
		day: text("day").notNull(),
		/** "read" | "watch" | "practice" | "build" | "other" */
		kind: text("kind").notNull(),
		what: text("what").notNull(),
		minutes: integer("minutes"),
		trackId: text("track_id").references(() => tracks.id, { onDelete: "set null" }),
		takeaway: text("takeaway"),
	},
	(t) => [index("learning_log_user_at_idx").on(t.userId, t.at)],
);

/** Answered recall cards only; unanswered cards are derived from takeaways. */
export const recallCards = pgTable(
	"recall_cards",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** `${trackId}:${sectionKey}` */
		cardKey: text("card_key").notNull(),
		/** 0..5, index into RECALL_STEPS. */
		step: integer("step").notNull(),
		/** YYYY-MM-DD */
		due: text("due").notNull(),
		lastAt: ts("last_at").notNull(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.cardKey] })],
);

export const weekReflections = pgTable(
	"week_reflections",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Monday of the week, YYYY-MM-DD. */
		week: text("week").notNull(),
		text: text("text").notNull(),
		updatedAt: updated(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.week] })],
);

// ---------------------------------------------------------------- plans, billing, metering

/** The learner's plan. Exactly one row per learner, created at sign-up as a trial. */
export const subscriptions = pgTable("subscriptions", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** "trial" | "steady" | "daily" | "own_key" | "unlimited" | "free" */
	plan: text("plan").notNull().default("trial"),
	/** "month" | "year" | null for trial/unlimited */
	interval: text("interval"),
	/** "trialing" | "active" | "past_due" | "canceled" */
	status: text("status").notNull().default("trialing"),
	/** Start of the plan (trial start, or the billing anchor without Stripe). */
	startedAt: ts("started_at").notNull().defaultNow(),
	currentPeriodStart: ts("current_period_start"),
	currentPeriodEnd: ts("current_period_end"),
	cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
	stripeCustomerId: text("stripe_customer_id").unique(),
	stripeSubscriptionId: text("stripe_subscription_id").unique(),
	updatedAt: updated(),
});

/** One Claude call. Dollars are frozen at write time. */
export const aiUsage = pgTable(
	"ai_usage",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		chatId: text("chat_id"),
		/** "turn" | "judge" | "design" | "compaction" | "graph" */
		work: text("work").notNull(),
		model: text("model").notNull(),
		inputTokens: integer("input_tokens").notNull().default(0),
		outputTokens: integer("output_tokens").notNull().default(0),
		cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
		cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
		webSearches: integer("web_searches").notNull().default(0),
		usd: numeric("usd", { precision: 12, scale: 6, mode: "number" }).notNull(),
		estimated: boolean("estimated").notNull().default(false),
		/** True when the learner's own key paid (Own key plan); not counted against budgets. */
		ownKey: boolean("own_key").notNull().default(false),
		createdAt: created(),
	},
	(t) => [index("ai_usage_user_created_idx").on(t.userId, t.createdAt), index("ai_usage_created_idx").on(t.createdAt)],
);

/** An Own key learner's Anthropic key, AES-256-GCM encrypted with ENCRYPTION_KEY. */
export const ownKeys = pgTable("own_keys", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	ciphertext: text("ciphertext").notNull(),
	iv: text("iv").notNull(),
	tag: text("tag").notNull(),
	last4: text("last4").notNull(),
	createdAt: created(),
});

// ---------------------------------------------------------------- analytics and operations

/** Product analytics, written by the server only. */
export const events = pgTable(
	"events",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
		name: text("name").notNull(),
		props: jsonb("props").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
		/** "web" | "ios" | "android" | "server" */
		platform: text("platform").notNull().default("server"),
		createdAt: created(),
	},
	(t) => [index("events_name_created_idx").on(t.name, t.createdAt), index("events_user_created_idx").on(t.userId, t.createdAt)],
);

/** "Request an invite" when SIGNUPS=invite. */
export const inviteRequests = pgTable("invite_requests", {
	id: text("id").primaryKey(),
	email: text("email").notNull().unique(),
	note: text("note"),
	/** "open" | "invited" | "dismissed" */
	status: text("status").notNull().default("open"),
	createdAt: created(),
	handledAt: ts("handled_at"),
});

/** Fixed-window counters for the API's own rate limits. */
export const rateLimits = pgTable("rate_limits", {
	key: text("key").primaryKey(),
	count: integer("count").notNull(),
	windowStart: ts("window_start").notNull(),
});

/** Background work (track design) picked up by the API's job runner. */
export const jobs = pgTable(
	"jobs",
	{
		id: text("id").primaryKey(),
		/** "design" | "graph" */
		kind: text("kind").notNull(),
		payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
		/** "queued" | "running" | "done" | "error" */
		status: text("status").notNull().default("queued"),
		attempts: integer("attempts").notNull().default(0),
		runAt: ts("run_at").notNull().defaultNow(),
		lockedAt: ts("locked_at"),
		error: text("error"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("jobs_status_run_idx").on(t.status, t.runAt)],
);

// ---------------------------------------------------------------- knowledge graph (restored feature)
// Everything here belongs to one learner and is deleted with them. The graph is private: no public
// profile reads any of it.

/** The graph's switches and look, one row per learner (core's GraphSettings and RenderSettings). */
export const graphSettings = pgTable("graph_settings", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** Pull ideas out of sessions and notes. */
	enabled: boolean("enabled").notNull().default(true),
	/** Let the prober and the practitioner read the graph. */
	graphTools: boolean("graph_tools").notNull().default(true),
	/** Unread tutor prose, in tokens, that starts an extraction. */
	extractionTokens: integer("extraction_tokens").notNull().default(4096),
	/** Core's RenderSettings; empty means the defaults. */
	render: jsonb("render").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
	updatedAt: updated(),
});

/** One idea. Ids are "n_" and 12 hex characters. */
export const graphNodes = pgTable(
	"graph_nodes",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		statement: text("statement").notNull(),
		aliases: jsonb("aliases").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
		/** [{ chatId, messageId }]: the session (or notes source) and the message each time it came up. */
		provenance: jsonb("provenance").$type<Array<{ chatId: string; messageId: string }>>().notNull().default(sql`'[]'::jsonb`),
		createdAt: created(),
	},
	(t) => [index("graph_nodes_user_idx").on(t.userId, t.createdAt)],
);

/** One argument: premises that together lead to the conclusion. Edges are worked out from these, never stored. Ids are "arg_...". */
export const graphChains = pgTable(
	"graph_chains",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		premises: jsonb("premises").$type<string[]>().notNull(),
		conclusion: text("conclusion").notNull(),
		provenance: jsonb("provenance").$type<Array<{ chatId: string; messageId: string }>>().notNull().default(sql`'[]'::jsonb`),
		createdAt: created(),
	},
	(t) => [index("graph_chains_user_idx").on(t.userId)],
);

/** Notes the learner imported. Ids are "src_...". The text itself is not kept. */
export const graphSources = pgTable(
	"graph_sources",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		/** "paste" | "file" */
		kind: text("kind").notNull(),
		characters: integer("characters").notNull().default(0),
		importedAt: created(),
	},
	(t) => [index("graph_sources_user_idx").on(t.userId, t.importedAt)],
);

/** A session (or notes source) that has been folded into the graph, and when. A session is never folded in twice. */
export const graphCheckpoints = pgTable(
	"graph_checkpoints",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** A chat id or a notes source id. */
		sourceId: text("source_id").notNull(),
		foldedAt: ts("folded_at").notNull().defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.sourceId] })],
);

/** One message folded in, by a fingerprint of the prose that was read. A message whose prose changes is read again. */
export const graphCoverage = pgTable(
	"graph_coverage",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		sourceId: text("source_id").notNull(),
		fingerprint: text("fingerprint").notNull(),
		tokens: integer("tokens").notNull().default(0),
		foldedAt: ts("folded_at").notNull().defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.sourceId, t.fingerprint] })],
);

/** Where the learner left each node on the canvas: { [nodeId]: { x, y } }. */
export const graphPositions = pgTable("graph_positions", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	positions: jsonb("positions").$type<Record<string, { x: number; y: number }>>().notNull().default(sql`'{}'::jsonb`),
	updatedAt: updated(),
});

// ---------------------------------------------------------------- teaching tools: learner files and background agents

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
	dataType: () => "bytea",
	toDriver: (value) => value,
	fromDriver: (value) => Buffer.from(value),
});

/**
 * A file a learner attached to a message (an image or a PDF), stored whole in Postgres.
 * Every read is scoped to `user_id`; the bytes are served only to their owner.
 */
export const learnerFiles = pgTable(
	"learner_files",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		/** Sniffed from the bytes, never taken from the upload: image/png, image/jpeg, image/gif, image/webp or application/pdf. */
		mime: text("mime").notNull(),
		/** "image" | "pdf" */
		kind: text("kind").notNull(),
		size: integer("size").notNull(),
		width: integer("width"),
		height: integer("height"),
		pageCount: integer("page_count"),
		bytes: bytea("bytes").notNull(),
		createdAt: created(),
	},
	(t) => [index("learner_files_user_idx").on(t.userId, t.createdAt)],
);

/**
 * What a learner sees about one background job (research, a visual, a demo, or any later kind):
 * who it is for, a title, and the result once it is done. The `jobs` row stays the queue entry.
 */
export const jobMeta = pgTable(
	"job_meta",
	{
		jobId: text("job_id")
			.primaryKey()
			.references(() => jobs.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		chatId: text("chat_id").references(() => chats.id, { onDelete: "cascade" }),
		/** The tutor's tool call that started it. One job per call. */
		toolUseId: text("tool_use_id"),
		kind: text("kind").notNull(),
		title: text("title").notNull(),
		/** What it is doing now, one short line. */
		activity: text("activity"),
		/** The finished result: { text } for research, { svg } for a visual, { html } for a demo. */
		result: jsonb("result").$type<Record<string, unknown>>(),
		/** Set once the tutor has been given the result. */
		deliveredAt: ts("delivered_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("job_meta_user_idx").on(t.userId, t.createdAt), index("job_meta_chat_idx").on(t.chatId)],
);

export type User = typeof user.$inferSelect;
export type Track = typeof tracks.$inferSelect;
export type Chat = typeof chats.$inferSelect;
export type ChatMessageRow = typeof chatMessages.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type AiUsageRow = typeof aiUsage.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type LearnerSettings = typeof learnerSettings.$inferSelect;
export type PublicProfileRow = typeof publicProfiles.$inferSelect;

// ================================================================ models and connections (restore/models)
// A learner on "Your own AI" saves providers here. Keys are encrypted (AES-256-GCM, ENCRYPTION_KEY); only
// the last four characters are ever read back out.

/** One saved provider: a preset (OpenAI, Gemini, ...) or a custom base URL. */
export const modelConnections = pgTable(
	"model_connections",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** A preset id from core's PROVIDER_IDS, or "custom". */
		provider: text("provider").notNull(),
		label: text("label").notNull(),
		/** The whole API base. For a preset this is the preset's own. */
		baseUrl: text("base_url").notNull(),
		ciphertext: text("ciphertext").notNull(),
		iv: text("iv").notNull(),
		tag: text("tag").notNull(),
		last4: text("last4").notNull(),
		/** Model ids the learner can pick: listed by the provider on "Test connection", or typed in. */
		models: jsonb("models").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
		/** Tokens a custom endpoint's models read at once; null uses what Renfy knows. */
		contextTokens: integer("context_tokens"),
		/** A custom endpoint's models accept a thinking level. */
		reasoning: boolean("reasoning").notNull().default(false),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("model_connections_user_idx").on(t.userId)],
);

/** Which model fills each slot, and the thinking level and cache preference. One row per learner. */
export const modelSlots = pgTable("model_slots", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	strongConnectionId: text("strong_connection_id").references(() => modelConnections.id, { onDelete: "set null" }),
	strongModel: text("strong_model"),
	cheapConnectionId: text("cheap_connection_id").references(() => modelConnections.id, { onDelete: "set null" }),
	cheapModel: text("cheap_model"),
	visionConnectionId: text("vision_connection_id").references(() => modelConnections.id, { onDelete: "set null" }),
	visionModel: text("vision_model"),
	/** "off" | "low" | "medium" | "high"; null leaves the model's own default. */
	strongThinking: text("strong_thinking"),
	/** "default" | "none" | "short" | "long" */
	cacheStrong: text("cache_strong").notNull().default("default"),
	cacheCheap: text("cache_cheap").notNull().default("default"),
	cacheVision: text("cache_vision").notNull().default("default"),
	updatedAt: updated(),
});

/** The learner's web search key for models other than Claude (Tavily, Brave or Exa). */
export const searchKeys = pgTable("search_keys", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	engine: text("engine").notNull(),
	ciphertext: text("ciphertext").notNull(),
	iv: text("iv").notNull(),
	tag: text("tag").notNull(),
	last4: text("last4").notNull(),
	createdAt: created(),
});

/** One chat's own model choice, over the saved slots. */
export const chatModels = pgTable("chat_models", {
	chatId: text("chat_id")
		.primaryKey()
		.references(() => chats.id, { onDelete: "cascade" }),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	connectionId: text("connection_id")
		.notNull()
		.references(() => modelConnections.id, { onDelete: "cascade" }),
	model: text("model").notNull(),
	thinking: text("thinking"),
	updatedAt: updated(),
});

export type ModelConnectionRow = typeof modelConnections.$inferSelect;
export type ModelSlotsRow = typeof modelSlots.$inferSelect;
export type GraphSettingsRow = typeof graphSettings.$inferSelect;
export type GraphNodeRow = typeof graphNodes.$inferSelect;
export type GraphChainRow = typeof graphChains.$inferSelect;
export type GraphSourceRow = typeof graphSources.$inferSelect;
export type LearnerFile = typeof learnerFiles.$inferSelect;
export type JobMeta = typeof jobMeta.$inferSelect;

// ================================================================ BUILT-IN PLUGINS: flashcards
// Cards a learner writes or makes from a lesson. A card has no schedule of its own: it comes back on the same
// 1, 3, 7, 14, 30 and 60 day steps as Recall, and its answers live in `recall_cards` under the key `card:<id>`.

export const flashcards = pgTable(
	"flashcards",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		front: text("front").notNull(),
		back: text("back").notNull(),
		/** Where it came from, in words the learner sees ("Python basics", "Written by hand"). */
		source: text("source").notNull().default(""),
		/** The learner's local day it was made, YYYY-MM-DD. A new card is first due the day after. */
		day: text("day").notNull(),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [index("flashcards_user_idx").on(t.userId, t.createdAt)],
);
export type FlashcardRow = typeof flashcards.$inferSelect;

// ---------------------------------------------------------------- Renfy Connect
// A learner runs a small program on their own computer (apps/connect). It pairs with a device
// token, collects model requests over HTTPS long polling and posts the streamed events back.
// Postgres is the meeting point, so any API instance can serve either side. See docs/connect.md.

/** A paired computer. Only the SHA-256 of its token is kept; the token itself is shown once. */
export const connectDevices = pgTable(
	"connect_devices",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		tokenHash: text("token_hash").notNull().unique(),
		/** The providers and models the program last reported. */
		providers: jsonb("providers").$type<Array<{ id: string; label: string; models: Array<{ id: string; name: string }> }>>().notNull().default(sql`'[]'::jsonb`),
		/** The last poll or event post. Online means this is within 60 seconds. */
		lastUsedAt: ts("last_used_at"),
		revokedAt: ts("revoked_at"),
		createdAt: created(),
	},
	(t) => [index("connect_devices_user_idx").on(t.userId)],
);

/** One model request waiting for, or being served by, a learner's computer. */
export const connectJobs = pgTable(
	"connect_jobs",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		provider: text("provider").notNull(),
		model: text("model").notNull(),
		request: jsonb("request").$type<Record<string, unknown>>().notNull(),
		/** "queued" | "claimed" | "done" | "error" | "cancelled" */
		status: text("status").notNull().default("queued"),
		deviceId: text("device_id").references(() => connectDevices.id, { onDelete: "set null" }),
		createdAt: created(),
		claimedAt: ts("claimed_at"),
		finishedAt: ts("finished_at"),
	},
	(t) => [index("connect_jobs_user_status_idx").on(t.userId, t.status), index("connect_jobs_created_idx").on(t.createdAt)],
);

/** The streamed events of a job, in order. The first copy of each (job, seq) wins. */
export const connectEvents = pgTable(
	"connect_events",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		jobId: text("job_id")
			.notNull()
			.references(() => connectJobs.id, { onDelete: "cascade" }),
		seq: integer("seq").notNull(),
		event: jsonb("event").$type<Record<string, unknown>>().notNull(),
		bytes: integer("bytes").notNull().default(0),
		createdAt: created(),
	},
	(t) => [uniqueIndex("connect_events_job_seq_idx").on(t.jobId, t.seq)],
);

export type ConnectDeviceRow = typeof connectDevices.$inferSelect;
export type ConnectJobRow = typeof connectJobs.$inferSelect;
// ---------------------------------------------------------------- workspace (shortcuts, appearance, dictation, tutor instructions, side questions)
// Added by the workspace restore. Every row belongs to one learner and goes with them.

/** One row per learner: their changed shortcuts, appearance and dictation language. Absent means all defaults. */
export const workspacePrefs = pgTable("workspace_prefs", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** Only the shortcuts that differ from the defaults: { "find": "alt+f" }. */
	keymap: jsonb("keymap").$type<Record<string, string>>().notNull().default({}),
	/** Colours, reading font and size, heading weight and an imported theme file. See core appearance.ts. */
	appearance: jsonb("appearance").$type<Record<string, unknown>>().notNull().default({}),
	dictationLanguage: text("dictation_language").notNull().default("en"),
	updatedAt: updated(),
});

/** A learner's Deepgram key for dictation, AES-256-GCM encrypted like own_keys. Never returned in full. */
export const dictationKeys = pgTable("dictation_keys", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	ciphertext: text("ciphertext").notNull(),
	iv: text("iv").notNull(),
	tag: text("tag").notNull(),
	last4: text("last4").notNull(),
	createdAt: created(),
});

/** A learner's own wording for one tutor instruction fragment. Used only in that learner's sessions. */
export const promptOverrides = pgTable(
	"prompt_overrides",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** The fragment, e.g. "teacher:20-teaching" or "shared:10-voice". */
		segment: text("segment").notNull(),
		body: text("body").notNull(),
		/** Switched off keeps the text but uses the default. */
		enabled: boolean("enabled").notNull().default(true),
		updatedAt: updated(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.segment] })],
);

/** A question asked on the side of a lesson, with the tutor's short answer. Not part of the lesson's transcript. */
export const sideQuestions = pgTable(
	"side_questions",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		chatId: text("chat_id")
			.notNull()
			.references(() => chats.id, { onDelete: "cascade" }),
		question: text("question").notNull(),
		quote: text("quote"),
		answer: text("answer").notNull(),
		createdAt: created(),
	},
	(t) => [index("side_questions_chat_idx").on(t.chatId, t.createdAt)],
);

