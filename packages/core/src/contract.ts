/**
 * The API contract: every endpoint the web, phone and admin apps call, with
 * its request body (zod, validated by the server) and its response type
 * (TypeScript only). The server implements exactly these; @renfy/client calls
 * exactly these. Change it here first.
 *
 * All learner endpoints need a signed-in session (cookie on web, bearer token
 * on the phone). Paths start with /api/v1. Errors are JSON
 * `{ error: string, code?: string, notice?: BudgetNotice }` with a 4xx/5xx status.
 */
import { z } from "zod";
import type { PublicBudget, BudgetNotice } from "./budget.ts";
import { ChatModelBody, ConnectionBody, ConnectionPatchBody, SearchKeyBody, SlotsBody } from "./connections.ts";
import type { ChatModelView, ChatUsageView, ConnectionsView, ConnectionView, TestConnectionResult } from "./connections.ts";
import { CreateConnectDeviceBody, type ConnectDeviceView, type CreatedConnectDevice } from "./connect.ts";
import type { AdminCommunity, CommunityPage, CommunityTrackDetail, OwnShare, TrackShareInfo } from "./community.ts";
import { DESCRIPTION_MAX, DESCRIPTION_MIN, REASON_MAX, REASON_MIN, REPORT_MAX, REPORT_MIN } from "./community.ts";
import type { CourseSummary, CourseView } from "./course.ts";
import type { GraphSnapshot } from "./graph.ts";
import type { GraphSettings } from "./graph-extract.ts";
import type { RenderSettings } from "./graph-layout.ts";
import type { LibraryEntry, LibraryTrackView } from "./course-library.ts";
import type { LogEntry } from "./learning-log.ts";
import type { NotebookView } from "./notebook.ts";
import type { FlashcardList, FlashcardView } from "./flashcards.ts";
import { BulkCardsBody, FlashcardBody, FlashcardPatch, GenerateCardsBody } from "./flashcards.ts";
import { CodeRun, TurnImage } from "./plugins.ts";
import type { PlanFact } from "./pricing.ts";
import type { ProfileView, ProfileSettings, PublicProfile } from "./profile.ts";
import type { ProgressView } from "./progress.ts";
import type { RecallCard } from "./recall.ts";
import type { TodayView } from "./today.ts";
import type { TodaySets } from "./today-sets.ts";
import type { BackgroundView, FileRef, FileView, ImageMark, WorkKind, WorkStatus } from "./teaching.ts";
import type { WeekReview } from "./week-review.ts";
import {
	DictationKeyBody,
	PromptOverrideBody,
	SideQuestionBody,
	UpdateWorkspaceBody,
	type DictationToken,
	type DictationView,
	type PromptsView,
	type SideQuestionView,
	type WorkspacePrefs,
} from "./workspace.ts";

// ------------------------------------------------------------------ shared enums

export const PLATFORM_HEADER = "x-renfy-platform"; // "web" | "ios" | "android"
export const Platforms = ["web", "ios", "android"] as const;
export type Platform = (typeof Platforms)[number];

export const WorkoutMinutes = [15, 30, 45, 60] as const;
export const WeeklyHours = [2, 3, 5, 7, 10, 15] as const;
export const Themes = ["light", "dark", "system"] as const;

// ------------------------------------------------------------------ me and settings

export interface Me {
	user: { id: string; name: string; email: string; role: "learner" | "admin"; timeZone: string; image: string | null };
	settings: StudySettingsDto;
	onboarded: boolean;
	budget: PublicBudget;
	profile: { handle: string | null; isPublic: boolean };
}

export interface StudySettingsDto {
	workoutMinutes: (typeof WorkoutMinutes)[number];
	weeklyHours: (typeof WeeklyHours)[number];
	reviewsEnabled: boolean;
	focusTrackId: string | null;
	theme: (typeof Themes)[number];
}

export const UpdateSettingsBody = z
	.object({
		name: z.string().trim().min(1).max(60),
		timeZone: z.string().min(1).max(64),
		workoutMinutes: z.union(WorkoutMinutes.map((n) => z.literal(n)) as [z.ZodLiteral<15>, z.ZodLiteral<30>, z.ZodLiteral<45>, z.ZodLiteral<60>]),
		weeklyHours: z.union(WeeklyHours.map((n) => z.literal(n)) as [z.ZodLiteral<2>, z.ZodLiteral<3>, z.ZodLiteral<5>, z.ZodLiteral<7>, z.ZodLiteral<10>, z.ZodLiteral<15>]),
		reviewsEnabled: z.boolean(),
		focusTrackId: z.string().max(80).nullable(),
		theme: z.enum(Themes),
	})
	.partial();
export type UpdateSettingsBody = z.infer<typeof UpdateSettingsBody>;

/** First run: optional name, the first ready-made track, workout length. */
export const OnboardingBody = z.object({
	name: z.string().trim().max(60).optional(),
	libraryId: z.string().min(1).max(40),
	workoutMinutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
	timeZone: z.string().min(1).max(64).optional(),
});
export type OnboardingBody = z.infer<typeof OnboardingBody>;

// ------------------------------------------------------------------ tracks

export const AddTrackBody = z.object({ libraryId: z.string().min(1).max(40) });
export const PatchTrackBody = z.object({ title: z.string().trim().min(1).max(200), archived: z.boolean() }).partial();
/** Tick or untick a section, and/or save its takeaway (max 500, empty clears). */
export const SectionUpdateBody = z.object({ done: z.boolean(), takeaway: z.string().max(500) }).partial();
export const ImportTrackBody = z.object({
	kind: z.enum(["problem", "lesson"]),
	title: z.string().trim().max(200).optional(),
	text: z.string().min(1).max(200_000),
});
export type SectionUpdateBody = z.infer<typeof SectionUpdateBody>;
export type ImportTrackBody = z.infer<typeof ImportTrackBody>;

// ------------------------------------------------------------------ track designs

export const DesignBody = z.object({
	goal: z.string().trim().min(3).max(300),
	why: z.string().trim().max(1000).optional(),
	background: z.string().trim().max(1000).optional(),
	hoursPerWeek: z.number().positive().max(80).optional(),
	haveMaterials: z.string().trim().max(2000).optional(),
	preferences: z.string().trim().max(1000).optional(),
	reviseTrackId: z.string().max(80).optional(),
});
export const ReviseDesignBody = z.object({ feedback: z.string().trim().min(1).max(2000) });
export type DesignBody = z.infer<typeof DesignBody>;

export interface DesignView {
	id: string;
	status: "running" | "ready" | "error" | "cancelled" | "accepted";
	input: DesignBody;
	activity: Array<{ at: string; text: string }>;
	/** The proposed track (core CourseDefinition) once ready. */
	plan: CourseView | null;
	minutes: number | null;
	weeks: number | null;
	error: string | null;
	trackId: string | null;
}

// ------------------------------------------------------------------ tutor

export const ChatPurposes = ["lesson", "review", "workout", "free"] as const;
export type ChatPurpose = (typeof ChatPurposes)[number];
export type TutorAgent = "prober" | "teacher" | "practitioner";

/** What a free session is for: to be taught something, or to practise it with problems. */
export const FreeSessionKinds = ["teach", "practice"] as const;
export type FreeSessionKind = (typeof FreeSessionKinds)[number];

export const StartChatBody = z.object({
	purpose: z.enum(ChatPurposes),
	/** Free sessions only: teach (the default) or practice. Ignored for a lesson, review or workout. */
	kind: z.enum(FreeSessionKinds).optional(),
	trackId: z.string().max(80).optional(),
	sectionKey: z.string().max(40).optional(),
	/** Reviews: how sure the learner is before starting (1..3), omitted when skipped. */
	sure: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
	/** Free practice / free lesson: what to work on. */
	topic: z.string().trim().max(500).optional(),
	/** Free sessions only: ideas picked from the learner's own knowledge graph, carried into the session as context. */
	nodeIds: z.array(z.string().min(1).max(40)).min(1).max(40).optional(),
});
export type StartChatBody = z.infer<typeof StartChatBody>;

export const RenameChatBody = z.object({ title: z.string().trim().min(1).max(80) });
export type RenameChatBody = z.infer<typeof RenameChatBody>;

/** Drawing pad: up to two PNG drawings sent with a message. */
const DrawingList = z.array(TurnImage).max(2).optional();

/** What the learner sends for one turn. */
export const TurnInput = z.discriminatedUnion("type", [
	/** The opening turn of a new chat (the server builds the opening prompt). */
	z.object({ type: z.literal("start") }),
	z
		.object({
			type: z.literal("text"),
			text: z.string().trim().max(8000),
			/** Files uploaded with POST /files, attached to this message (images and PDFs). */
			fileIds: z.array(z.string().min(1).max(64)).max(4).optional(),
			/** Drawings from the pad, sent inline. */
			images: DrawingList,
		})
		.refine((v) => v.text.length > 0 || (v.fileIds?.length ?? 0) > 0 || (v.images?.length ?? 0) > 0, { message: "Write a message, attach a file or send a drawing" }),
	z.object({
		type: z.literal("answer"),
		toolUseId: z.string().min(1).max(100),
		/** An option value (single choice), several values (multi), or free text. A coding question's answer is the code (up to 20000 characters). */
		answer: z.union([z.string().max(20000), z.array(z.string().max(500)).max(20)]),
		confidence: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
		dontKnow: z.boolean().optional(),
		/** Drawing pad: PNG drawings that go with the answer. */
		images: DrawingList,
		/** Coding questions: what the learner's own browser reported from running the tests. */
		run: CodeRun.optional(),
	}),
	/** Practice: the learner's working on the open problem. */
	z.object({ type: z.literal("thinking"), text: z.string().trim().min(1).max(8000), images: DrawingList }),
	/** Practice: pose the next problem. */
	z.object({ type: z.literal("next") }),
	/** Practice: the learner's code for an open coding problem, with their thinking and the test run their browser reported. */
	z.object({
		type: z.literal("code"),
		code: z.string().min(1).max(20000),
		text: z.string().trim().max(8000).optional(),
		run: CodeRun.optional(),
		images: DrawingList,
	}),
]);
export type TurnInput = z.infer<typeof TurnInput>;

/** What the learner's editor needs for a coding question or problem. The tests themselves are fetched when the learner runs them. */
export interface CodeSpec {
	language: string;
	starterCode?: string;
	/** True when the tutor wrote JavaScript tests, which this browser can run. */
	runnable: boolean;
}

export type { FlashcardList, FlashcardView } from "./flashcards.ts";

export interface QuestionOption {
	label: string;
	value: string;
	description?: string;
}

/** One thing shown in the lesson transcript. Answers are never sent before the learner answers. */
export type TranscriptItem =
	| { type: "learner"; id: string; text: string; at: string; files?: FileRef[]; drawings?: string[] }
	| { type: "tutor"; id: string; markdown: string; at: string }
	| {
			type: "question";
			id: string; // the tool_use id; answer with TurnInput "answer"
			tool: "probe" | "recall" | "quiz" | "explain" | "ask" | "code";
			/** quiz/explain only. */
			stage?: "predict" | "check";
			question: string;
			details?: string;
			options?: QuestionOption[];
			multiSelect?: boolean;
			at: string;
			answered?: {
				answer: string | string[];
				confidence?: 1 | 2 | 3;
				dontKnow?: boolean;
				/** Graded questions only (probe, quiz). */
				correct?: boolean;
				/** Revealed after answering. */
				correctAnswer?: string;
				explanation?: string;
				/** Coding questions: the model solution, and what the learner's browser reported from the tests. */
				modelSolution?: string;
				run?: CodeRun;
				/** Drawing pad: ids of the drawings sent with the answer (GET /chats/:id/drawings/:drawingId). */
				drawings?: string[];
			};
			/** Coding questions: how the editor should open. */
			code?: CodeSpec;
	  }
	| { type: "plan"; id: string; mermaid: string; nodes: Array<{ id: string; title: string }>; current?: string; at: string }
	| { type: "problem"; id: string; statement: string; mode: "recall" | "discrimination" | "composition"; at: string; open: boolean; code?: CodeSpec }
	| { type: "thinking"; id: string; text: string; at: string; drawings?: string[] }
	| { type: "submission"; id: string; language: string; code: string; thinking?: string; run?: CodeRun; at: string; drawings?: string[] }
	| {
			type: "conclusion";
			id: string;
			outcome: "solved" | "solvedWithHints" | "movedOn" | "surrendered" | "dismissed";
			verdict: string;
			modelSolution?: string;
			at: string;
	  }
	| { type: "notice"; id: string; text: string; at: string }
	/** One of the learner's pictures, shown by the tutor with optional marks drawn over it (fractions of its size). */
	| { type: "image"; id: string; fileId: string; name: string; caption?: string; width: number | null; height: number | null; marks: ImageMark[]; gone?: boolean; at: string }
	/** Something the tutor sent to a background job: research notes, a figure, or an interactive demonstration. */
	| {
			type: "work";
			id: string;
			jobId: string | null;
			kind: WorkKind;
			title: string;
			status: WorkStatus;
			activity?: string;
			/** Research: the notes. */
			text?: string;
			/** Visual: a checked SVG. */
			svg?: string;
			/** Demo: the page, to be shown only in a sandboxed frame with the demo policy. */
			html?: string;
			notes?: string;
			error?: string;
			at: string;
	  };

export interface ChatSummary {
	id: string;
	title: string;
	purpose: ChatPurpose;
	/** Who runs the session: the prober and teacher teach, the practitioner sets problems. */
	agent: TutorAgent;
	trackId: string | null;
	sectionKey: string | null;
	updatedAt: string;
}

export interface ChatView extends ChatSummary {
	agent: TutorAgent;
	running: boolean;
	items: TranscriptItem[];
	/** The open question or problem the learner must answer next, if any (an item id). */
	pending: string | null;
	/** Set when this chat is a review that has been judged. */
	review: { verdict: "got" | "shaky" | "lost" | null; why: string | null } | null;
	/** The section this chat teaches, for the lesson bar. */
	section: { trackId: string; trackTitle: string; key: string; title: string; kind: "lesson" | "problem"; done: boolean } | null;
	/** Set when the session was started from ideas picked in the knowledge graph. */
	graphContext?: GraphContextView | null;
}

/** The ideas a session was started from, and the reasoning among them. */
export interface GraphContextView {
	propositions: Array<{ id: string; name: string; statement: string }>;
	chains: string[];
}

/**
 * Server-sent events from POST /api/v1/chats/:id/turns (text/event-stream,
 * one JSON object per `data:` line, ending with a `done` or `error` event).
 */
export type TutorStreamEvent =
	| { type: "status"; status: "thinking" | "searching" | "writing" }
	| { type: "text"; itemId: string; delta: string }
	| { type: "item"; item: TranscriptItem }
	| { type: "notice"; message: string }
	| { type: "done"; agent: TutorAgent; pending: string | null }
	| { type: "error"; message: string; code?: string; notice?: BudgetNotice };

export interface ReviewResultView {
	verdict: "got" | "shaky" | "lost" | null;
	why: string | null;
	/** Next due day after this review, YYYY-MM-DD, or null when the ladder is finished. */
	nextDue: string | null;
}

// ------------------------------------------------------------------ recall, log, week, profile

export interface RecallView {
	/** Up to 10 cards, most overdue first. */
	cards: RecallCard[];
	dueCount: number;
	nextDue: string | null;
}
export const RecallAnswerBody = z.object({ key: z.string().min(3).max(200), answer: z.enum(["had", "not-yet"]) });
export const RecallFinishBody = z.object({ answered: z.number().int().min(1).max(50) });

export const LogBody = z.object({
	kind: z.enum(["read", "watch", "practice", "build", "other"]),
	what: z.string().trim().min(1).max(200),
	minutes: z.number().int().min(1).max(600).optional(),
	trackId: z.string().max(80).optional(),
	takeaway: z.string().trim().max(500).optional(),
});
export type LogBody = z.infer<typeof LogBody>;

export const ReflectionBody = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: z.string().max(2000) });

export const ProfileBody = z
	.object({
		handle: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/).nullable(),
		displayName: z.string().trim().max(60),
		bio: z.string().trim().max(140),
		isPublic: z.boolean(),
		hiddenBlocks: z.array(z.enum(["numbers", "days", "shelf", "graph", "topics", "takeaways", "problems", "papers", "authored", "lately"])).max(10),
		hiddenTrackIds: z.array(z.string().max(80)).max(500),
		sharedTakeaways: z.array(z.string().max(200)).max(500),
		/** Up to three addresses; the server keeps the ones `cleanLink` accepts. */
		links: z.array(z.string().trim().max(200)).max(3),
		/** The key the profile picture is drawn from. */
		avatar: z.string().regex(/^[a-z0-9]{6,16}$/),
		/** The one argument (a graph chain id) to show, or null for none. */
		argumentId: z.string().max(80).nullable(),
		/** What the header sits on. */
		backdrop: z.enum(["plain", "paper", "sky", "glass"]),
		/** Show the tutor's note on the page. Stays off while there is no note. */
		showNote: z.boolean(),
	})
	.partial();
export type ProfileBody = z.infer<typeof ProfileBody>;

export interface ProfilePage {
	/** The older private view. The phone still draws it. */
	view: ProfileView;
	settings: ProfileSettings & { handle: string | null };
	/** The page as visitors see it, or would see it: built whether or not it is public. */
	show: PublicProfile;
	/** The learner's arguments, newest first, for choosing the one to show (at most 100). */
	arguments: { id: string; conclusion: string }[];
	/** The learner's own copy of the tutor's note, shown or not, or null when none is written. `at` is a real moment. */
	note: { paragraphs: string[]; at: string | null; sessions: number } | null;
	/** The same as `show` while the page is live, else null. */
	preview: PublicProfile | null;
	url: string | null;
}

// ------------------------------------------------------------------ billing

export interface BillingView {
	plan: "trial" | "steady" | "daily" | "own_key" | "unlimited" | "free";
	interval: "month" | "year" | null;
	status: "trialing" | "active" | "past_due" | "canceled";
	periodEnd: string | null;
	cancelAtPeriodEnd: boolean;
	budget: PublicBudget;
	/** False until the owner sets Stripe keys; plan buttons then start the trial only. */
	stripeEnabled: boolean;
	ownKeyLast4: string | null;
	plans: PlanFact[];
}
export const CheckoutBody = z.object({ plan: z.enum(["steady", "daily", "own_key"]), interval: z.enum(["month", "year"]) });
export const OwnKeyBody = z.object({ key: z.string().trim().min(20).max(300) });

// ------------------------------------------------------------------ public (no sign-in)

export const InviteRequestBody = z.object({
	email: z.string().trim().toLowerCase().email().max(254),
	note: z.string().trim().max(280).optional(),
	/** Honeypot; must be empty. */
	website: z.string().max(0).optional(),
});

export interface PublicConfig {
	signups: "open" | "invite" | "closed";
	pricing: boolean;
	stripeEnabled: boolean;
	googleSignIn: boolean;
	sourceUrl: string | null;
	plans: PlanFact[];
}

// ------------------------------------------------------------------ community tracks

/** The description a learner writes when sharing a track. The server trims it and checks it again. */
export const ShareTrackBody = z.object({ description: z.string().min(1).max(DESCRIPTION_MAX * 2) });
export type ShareTrackBody = z.infer<typeof ShareTrackBody>;

export const ReportTrackBody = z.object({ reason: z.string().min(1).max(REPORT_MAX * 2) });
export type ReportTrackBody = z.infer<typeof ReportTrackBody>;

/** The owner's reason for not approving a track, or for taking it down. The learner reads it. */
export const DecisionBody = z.object({ reason: z.string().min(1).max(REASON_MAX * 2) });
export type DecisionBody = z.infer<typeof DecisionBody>;

/** The length limits, for forms that show a counter. */
export const COMMUNITY_LIMITS = { descriptionMin: DESCRIPTION_MIN, descriptionMax: DESCRIPTION_MAX, reportMin: REPORT_MIN, reportMax: REPORT_MAX, reasonMin: REASON_MIN, reasonMax: REASON_MAX } as const;

// ------------------------------------------------------------------ admin

export interface SeriesPoint {
	day: string; // YYYY-MM-DD (UTC)
	value: number;
}

export interface AdminOverview {
	range: { from: string; to: string };
	totals: { learners: number; newLearners: number; activeToday: number; activeThisWeek: number; payingLearners: number; aiCostUsd: number; revenueUsd: number | null };
	signups: SeriesPoint[];
	dailyActive: SeriesPoint[];
	setsCompleted: SeriesPoint[];
	aiCostUsd: SeriesPoint[];
	/** Share of the range's new learners who finished a first section within 7 days, 0..1. */
	activationRate: number;
	planMix: Record<string, number>;
	platforms: Record<string, number>;
	/**
	 * Where the range's sign-ups came from, most first. For each source: how many signed up,
	 * how many of those have finished a section, and how many pay today. "unknown" is a sign-up
	 * with no source noted (the phone app, or a browser that blocks cookies).
	 */
	signupSources: Array<{ source: string; medium: string; signups: number; activated: number; paying: number }>;
	/** Community tracks as they stand now (not for the range): waiting for review, approved, and approved with reports. */
	community: { waiting: number; approved: number; reported: number };
}

export interface AdminRetention {
	/** One row per sign-up week (Monday), newest first; retained[k] = share active in week k after sign-up, 0..1. */
	cohorts: Array<{ week: string; size: number; retained: number[] }>;
}

export interface AdminLearning {
	sectionsFinished: SeriesPoint[];
	reviewsAnswered: SeriesPoint[];
	/** Share of judged reviews with verdict "got", per day, 0..1. */
	reviewPassRate: SeriesPoint[];
	recallDrills: SeriesPoint[];
	topTracks: Array<{ libraryId: string | null; title: string; learners: number; sectionsFinished: number }>;
	funnel: Array<{ step: string; learners: number }>;
}

export interface AdminCosts {
	byDay: SeriesPoint[];
	byPlan: Record<string, number>;
	byWork: Record<string, number>;
	topLearners: Array<{ userId: string; email: string; plan: string; usd: number }>;
}

export interface AdminUserRow {
	id: string;
	name: string;
	email: string;
	role: "learner" | "admin";
	plan: string;
	status: string;
	createdAt: string;
	lastActiveAt: string | null;
	usdThisPeriod: number;
	banned: boolean;
}

export interface AdminUserDetail extends AdminUserRow {
	timeZone: string;
	budget: PublicBudget;
	budgetUsd: number | null;
	tracks: Array<{ id: string; title: string; done: number; total: number }>;
	events: Array<{ id: number; name: string; props: Record<string, unknown>; platform: string; at: string }>;
}

export const AdminPatchUserBody = z
	.object({
		plan: z.enum(["trial", "steady", "daily", "own_key", "unlimited", "free"]),
		role: z.enum(["learner", "admin"]),
		banned: z.boolean(),
		profileBlocked: z.boolean(),
	})
	.partial();

export interface AdminInviteRequest {
	id: string;
	email: string;
	note: string | null;
	status: "open" | "invited" | "dismissed";
	createdAt: string;
}

// ------------------------------------------------------------------ knowledge graph

export interface GraphSourceView {
	id: string;
	title: string;
	kind: "paste" | "file";
	importedAt: string;
	/** Ideas that came from this source and are still in the graph. */
	ideas: number;
}

/** Everything the graph page needs. The graph is private: no public page reads it. */
export interface GraphPage {
	graph: GraphSnapshot;
	settings: GraphSettings;
	render: RenderSettings;
	sources: GraphSourceView[];
	/** Extraction work for this learner. `waiting` is true when it is held until tutoring is available again. */
	work: { pending: number; waiting: boolean };
}

export const GraphSettingsBody = z
	.object({ enabled: z.boolean(), graphTools: z.boolean(), extractionTokens: z.number().int().min(500).max(100_000) })
	.partial();
export type GraphSettingsBody = z.infer<typeof GraphSettingsBody>;

export const GraphRenderBody = z
	.object({ nodeSize: z.number().min(4).max(20), edgeWidth: z.number().min(0.5).max(4), labelZoom: z.number().min(0.2).max(3), clusterLabels: z.boolean() })
	.partial();

/** Where nodes sit on the canvas, by node id. */
export const GraphPositionsBody = z.object({
	positions: z
		.record(z.string().min(1).max(40), z.object({ x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) }))
		.refine((p) => Object.keys(p).length <= 5000, "Too many positions"),
});

/** Notes to read: pasted, or the text of an uploaded text or Markdown file. */
export const GraphImportBody = z.object({
	title: z.string().trim().max(120).optional(),
	kind: z.enum(["paste", "file"]).default("paste"),
	text: z.string().trim().min(20, "These notes are too short to read.").max(200_000, "These notes are too long. Import them in parts."),
});
export type GraphImportBody = z.input<typeof GraphImportBody>;

export const GraphExtractBody = z.object({ chatId: z.string().min(1).max(80) });

export interface GraphDeleteResult {
	nodesRemoved: number;
	chainsRemoved: number;
}

// ------------------------------------------------------------------ the endpoint table

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
/** A response type marker; carries no runtime value. */
export const res = <T>() => undefined as unknown as T;

export interface EndpointDef<B extends z.ZodType | undefined = z.ZodType | undefined, R = unknown> {
	method: Method;
	path: string;
	body?: B;
	res: R;
	auth: "public" | "learner" | "admin";
}

const e = <B extends z.ZodType | undefined, R>(def: EndpointDef<B, R>) => def;

export const endpoints = {
	// public
	config: e({ method: "GET", path: "/api/v1/public/config", res: res<PublicConfig>(), auth: "public" }),
	publicProfile: e({ method: "GET", path: "/api/v1/public/profiles/:handle", res: res<PublicProfile>(), auth: "public" }),
	requestInvite: e({ method: "POST", path: "/api/v1/public/invite-requests", body: InviteRequestBody, res: res<{ ok: true }>(), auth: "public" }),

	// me
	me: e({ method: "GET", path: "/api/v1/me", res: res<Me>(), auth: "learner" }),
	updateSettings: e({ method: "PATCH", path: "/api/v1/me/settings", body: UpdateSettingsBody, res: res<Me>(), auth: "learner" }),
	onboard: e({ method: "POST", path: "/api/v1/me/onboarding", body: OnboardingBody, res: res<{ trackId: string }>(), auth: "learner" }),
	deleteAccount: e({ method: "DELETE", path: "/api/v1/me", res: res<{ ok: true }>(), auth: "learner" }),
	exportData: e({ method: "GET", path: "/api/v1/me/export", res: res<Record<string, unknown>>(), auth: "learner" }),

	// tracks
	library: e({ method: "GET", path: "/api/v1/library", res: res<LibraryEntry[]>(), auth: "learner" }),
	libraryTrack: e({ method: "GET", path: "/api/v1/library/:id", res: res<LibraryTrackView>(), auth: "learner" }),
	tracks: e({ method: "GET", path: "/api/v1/tracks", res: res<{ active: CourseSummary[]; archived: CourseSummary[] }>(), auth: "learner" }),
	addTrack: e({ method: "POST", path: "/api/v1/tracks", body: AddTrackBody, res: res<{ trackId: string }>(), auth: "learner" }),
	importTrack: e({ method: "POST", path: "/api/v1/tracks/import", body: ImportTrackBody, res: res<{ trackId: string }>(), auth: "learner" }),
	track: e({ method: "GET", path: "/api/v1/tracks/:id", res: res<CourseView>(), auth: "learner" }),
	patchTrack: e({ method: "PATCH", path: "/api/v1/tracks/:id", body: PatchTrackBody, res: res<CourseView>(), auth: "learner" }),
	deleteTrack: e({ method: "DELETE", path: "/api/v1/tracks/:id", res: res<{ ok: true }>(), auth: "learner" }),
	updateSection: e({ method: "PUT", path: "/api/v1/tracks/:id/sections/:key", body: SectionUpdateBody, res: res<CourseView>(), auth: "learner" }),

	// community tracks
	trackShare: e({ method: "GET", path: "/api/v1/tracks/:id/share", res: res<TrackShareInfo>(), auth: "learner" }),
	shareTrack: e({ method: "POST", path: "/api/v1/tracks/:id/share", body: ShareTrackBody, res: res<TrackShareInfo>(), auth: "learner" }),
	mySharedTracks: e({ method: "GET", path: "/api/v1/me/shared", res: res<OwnShare[]>(), auth: "learner" }),
	withdrawShare: e({ method: "DELETE", path: "/api/v1/me/shared/:id", res: res<{ ok: true }>(), auth: "learner" }),
	community: e({ method: "GET", path: "/api/v1/community", res: res<CommunityPage>(), auth: "learner" }),
	communityTrack: e({ method: "GET", path: "/api/v1/community/:id", res: res<CommunityTrackDetail>(), auth: "learner" }),
	addCommunityTrack: e({ method: "POST", path: "/api/v1/community/:id/add", res: res<{ trackId: string; existing: boolean }>(), auth: "learner" }),
	reportCommunityTrack: e({ method: "POST", path: "/api/v1/community/:id/report", body: ReportTrackBody, res: res<{ ok: true }>(), auth: "learner" }),

	// designs
	startDesign: e({ method: "POST", path: "/api/v1/designs", body: DesignBody, res: res<DesignView>(), auth: "learner" }),
	design: e({ method: "GET", path: "/api/v1/designs/:id", res: res<DesignView>(), auth: "learner" }),
	reviseDesign: e({ method: "POST", path: "/api/v1/designs/:id/revise", body: ReviseDesignBody, res: res<DesignView>(), auth: "learner" }),
	acceptDesign: e({ method: "POST", path: "/api/v1/designs/:id/accept", res: res<{ trackId: string }>(), auth: "learner" }),
	cancelDesign: e({ method: "DELETE", path: "/api/v1/designs/:id", res: res<{ ok: true }>(), auth: "learner" }),

	// today and the daily loop
	today: e({ method: "GET", path: "/api/v1/today", res: res<TodayView & { sets: TodaySets; recallDue: number }>(), auth: "learner" }),

	// tutor
	chats: e({ method: "GET", path: "/api/v1/chats", res: res<ChatSummary[]>(), auth: "learner" }),
	startChat: e({ method: "POST", path: "/api/v1/chats", body: StartChatBody, res: res<{ chatId: string }>(), auth: "learner" }),
	chat: e({ method: "GET", path: "/api/v1/chats/:id", res: res<ChatView>(), auth: "learner" }),
	renameChat: e({ method: "PATCH", path: "/api/v1/chats/:id", body: RenameChatBody, res: res<ChatSummary>(), auth: "learner" }),
	/** Streams TutorStreamEvent over SSE; use the client's streamTurn(), not call(). */
	turn: e({ method: "POST", path: "/api/v1/chats/:id/turns", body: TurnInput, res: res<TutorStreamEvent>(), auth: "learner" }),
	/** Coding questions: the tests the tutor wrote for the open question or problem, fetched when the learner runs them. */
	codeTests: e({ method: "GET", path: "/api/v1/chats/:id/tests/:toolUseId", res: res<{ language: string; code: string }>(), auth: "learner" }),
	/** Drawing pad: a drawing the learner sent, as PNG bytes. */
	chatDrawing: e({ method: "GET", path: "/api/v1/chats/:id/drawings/:drawingId", res: res<string>(), auth: "learner" }),
	finishReview: e({ method: "POST", path: "/api/v1/chats/:id/finish-review", res: res<ReviewResultView>(), auth: "learner" }),
	deleteChat: e({ method: "DELETE", path: "/api/v1/chats/:id", res: res<{ ok: true }>(), auth: "learner" }),

	// learner files and background agents
	/** Multipart upload (field "file"); use the client's uploadFile(), not call(). */
	uploadFile: e({ method: "POST", path: "/api/v1/files", res: res<FileView>(), auth: "learner" }),
	file: e({ method: "GET", path: "/api/v1/files/:id", res: res<FileView>(), auth: "learner" }),
	/** The bytes, for the owner only. */
	fileContent: e({ method: "GET", path: "/api/v1/files/:id/content", res: res<string>(), auth: "learner" }),
	deleteFile: e({ method: "DELETE", path: "/api/v1/files/:id", res: res<{ ok: true }>(), auth: "learner" }),
	background: e({ method: "GET", path: "/api/v1/background", res: res<BackgroundView>(), auth: "learner" }),
	stopBackground: e({ method: "DELETE", path: "/api/v1/background/:id", res: res<{ ok: true }>(), auth: "learner" }),

	// recall, notebook, progress, week, log
	recall: e({ method: "GET", path: "/api/v1/recall", res: res<RecallView>(), auth: "learner" }),
	recallAnswer: e({ method: "POST", path: "/api/v1/recall/answers", body: RecallAnswerBody, res: res<{ ok: true }>(), auth: "learner" }),
	recallFinish: e({ method: "POST", path: "/api/v1/recall/finish", body: RecallFinishBody, res: res<{ ok: true }>(), auth: "learner" }),
	notebook: e({ method: "GET", path: "/api/v1/notebook", res: res<NotebookView>(), auth: "learner" }),
	notebookMarkdown: e({ method: "GET", path: "/api/v1/notebook/markdown", res: res<string>(), auth: "learner" }),
	progress: e({ method: "GET", path: "/api/v1/progress", res: res<ProgressView>(), auth: "learner" }),
	week: e({ method: "GET", path: "/api/v1/week", res: res<WeekReview>(), auth: "learner" }),
	saveReflection: e({ method: "PUT", path: "/api/v1/week/reflection", body: ReflectionBody, res: res<WeekReview>(), auth: "learner" }),
	addLog: e({ method: "POST", path: "/api/v1/log", body: LogBody, res: res<LogEntry>(), auth: "learner" }),
	editLog: e({ method: "PATCH", path: "/api/v1/log/:id", body: LogBody.partial(), res: res<LogEntry>(), auth: "learner" }),
	deleteLog: e({ method: "DELETE", path: "/api/v1/log/:id", res: res<{ ok: true }>(), auth: "learner" }),

	// profile
	profile: e({ method: "GET", path: "/api/v1/profile", res: res<ProfilePage>(), auth: "learner" }),
	updateProfile: e({ method: "PATCH", path: "/api/v1/profile", body: ProfileBody, res: res<ProfilePage>(), auth: "learner" }),
	writeProfileNote: e({ method: "POST", path: "/api/v1/profile/note", res: res<ProfilePage>(), auth: "learner" }),
	removeProfileNote: e({ method: "DELETE", path: "/api/v1/profile/note", res: res<ProfilePage>(), auth: "learner" }),

	// billing
	billing: e({ method: "GET", path: "/api/v1/billing", res: res<BillingView>(), auth: "learner" }),
	checkout: e({ method: "POST", path: "/api/v1/billing/checkout", body: CheckoutBody, res: res<{ url: string }>(), auth: "learner" }),
	portal: e({ method: "POST", path: "/api/v1/billing/portal", res: res<{ url: string }>(), auth: "learner" }),
	saveOwnKey: e({ method: "PUT", path: "/api/v1/billing/own-key", body: OwnKeyBody, res: res<BillingView>(), auth: "learner" }),
	deleteOwnKey: e({ method: "DELETE", path: "/api/v1/billing/own-key", res: res<BillingView>(), auth: "learner" }),

	// models and connections (Your own AI)
	connections: e({ method: "GET", path: "/api/v1/connections", res: res<ConnectionsView>(), auth: "learner" }),
	addConnection: e({ method: "POST", path: "/api/v1/connections", body: ConnectionBody, res: res<ConnectionView>(), auth: "learner" }),
	patchConnection: e({ method: "PATCH", path: "/api/v1/connections/:id", body: ConnectionPatchBody, res: res<ConnectionView>(), auth: "learner" }),
	deleteConnection: e({ method: "DELETE", path: "/api/v1/connections/:id", res: res<{ ok: true }>(), auth: "learner" }),
	testConnection: e({ method: "POST", path: "/api/v1/connections/:id/test", res: res<TestConnectionResult>(), auth: "learner" }),
	saveModelSlots: e({ method: "PUT", path: "/api/v1/model-slots", body: SlotsBody, res: res<ConnectionsView>(), auth: "learner" }),
	saveSearchKey: e({ method: "PUT", path: "/api/v1/search-key", body: SearchKeyBody, res: res<ConnectionsView>(), auth: "learner" }),
	deleteSearchKey: e({ method: "DELETE", path: "/api/v1/search-key", res: res<ConnectionsView>(), auth: "learner" }),
	chatModel: e({ method: "GET", path: "/api/v1/chats/:id/model", res: res<ChatModelView>(), auth: "learner" }),
	saveChatModel: e({ method: "PUT", path: "/api/v1/chats/:id/model", body: ChatModelBody, res: res<ChatModelView>(), auth: "learner" }),
	chatUsage: e({ method: "GET", path: "/api/v1/chats/:id/usage", res: res<ChatUsageView>(), auth: "learner" }),
	// built-in plugins: flashcards (cards are Recall cards, so answering them is the recall endpoints)
	flashcards: e({ method: "GET", path: "/api/v1/flashcards", res: res<FlashcardList>(), auth: "learner" }),
	addFlashcard: e({ method: "POST", path: "/api/v1/flashcards", body: FlashcardBody, res: res<FlashcardView>(), auth: "learner" }),
	addFlashcards: e({ method: "POST", path: "/api/v1/flashcards/bulk", body: BulkCardsBody, res: res<{ added: number }>(), auth: "learner" }),
	generateFlashcards: e({ method: "POST", path: "/api/v1/flashcards/generate", body: GenerateCardsBody, res: res<{ cards: Array<{ front: string; back: string }> }>(), auth: "learner" }),
	editFlashcard: e({ method: "PATCH", path: "/api/v1/flashcards/:id", body: FlashcardPatch, res: res<FlashcardView>(), auth: "learner" }),
	deleteFlashcard: e({ method: "DELETE", path: "/api/v1/flashcards/:id", res: res<{ ok: true }>(), auth: "learner" }),
	// Renfy Connect: pairing a learner's own computer (the computer's own calls are in connect.ts, not here)
	connectDevices: e({ method: "GET", path: "/api/v1/connect/devices", res: res<ConnectDeviceView[]>(), auth: "learner" }),
	createConnectDevice: e({ method: "POST", path: "/api/v1/connect/devices", body: CreateConnectDeviceBody, res: res<CreatedConnectDevice>(), auth: "learner" }),
	revokeConnectDevice: e({ method: "DELETE", path: "/api/v1/connect/devices/:id", res: res<{ ok: true }>(), auth: "learner" }),
	// workspace: shortcuts and appearance, dictation, the tutor's instructions, side questions
	workspace: e({ method: "GET", path: "/api/v1/me/workspace", res: res<WorkspacePrefs>(), auth: "learner" }),
	updateWorkspace: e({ method: "PATCH", path: "/api/v1/me/workspace", body: UpdateWorkspaceBody, res: res<WorkspacePrefs>(), auth: "learner" }),
	dictation: e({ method: "GET", path: "/api/v1/dictation", res: res<DictationView>(), auth: "learner" }),
	saveDictationKey: e({ method: "PUT", path: "/api/v1/dictation/key", body: DictationKeyBody, res: res<DictationView>(), auth: "learner" }),
	deleteDictationKey: e({ method: "DELETE", path: "/api/v1/dictation/key", res: res<DictationView>(), auth: "learner" }),
	dictationToken: e({ method: "POST", path: "/api/v1/dictation/token", res: res<DictationToken>(), auth: "learner" }),
	prompts: e({ method: "GET", path: "/api/v1/me/prompts", res: res<PromptsView>(), auth: "learner" }),
	savePrompt: e({ method: "PUT", path: "/api/v1/me/prompts/:key", body: PromptOverrideBody, res: res<PromptsView>(), auth: "learner" }),
	resetPrompt: e({ method: "DELETE", path: "/api/v1/me/prompts/:key", res: res<PromptsView>(), auth: "learner" }),
	sideQuestions: e({ method: "GET", path: "/api/v1/chats/:id/side-questions", res: res<SideQuestionView[]>(), auth: "learner" }),
	askSideQuestion: e({ method: "POST", path: "/api/v1/chats/:id/side-questions", body: SideQuestionBody, res: res<SideQuestionView>(), auth: "learner" }),

	// admin
	adminOverview: e({ method: "GET", path: "/api/v1/admin/overview", res: res<AdminOverview>(), auth: "admin" }),
	adminRetention: e({ method: "GET", path: "/api/v1/admin/retention", res: res<AdminRetention>(), auth: "admin" }),
	adminLearning: e({ method: "GET", path: "/api/v1/admin/learning", res: res<AdminLearning>(), auth: "admin" }),
	adminCosts: e({ method: "GET", path: "/api/v1/admin/costs", res: res<AdminCosts>(), auth: "admin" }),
	adminUsers: e({ method: "GET", path: "/api/v1/admin/users", res: res<{ items: AdminUserRow[]; nextCursor: string | null }>(), auth: "admin" }),
	adminUser: e({ method: "GET", path: "/api/v1/admin/users/:id", res: res<AdminUserDetail>(), auth: "admin" }),
	adminPatchUser: e({ method: "PATCH", path: "/api/v1/admin/users/:id", body: AdminPatchUserBody, res: res<AdminUserDetail>(), auth: "admin" }),
	adminInviteRequests: e({ method: "GET", path: "/api/v1/admin/invite-requests", res: res<AdminInviteRequest[]>(), auth: "admin" }),
	adminHandleInviteRequest: e({
		method: "PATCH",
		path: "/api/v1/admin/invite-requests/:id",
		body: z.object({ status: z.enum(["invited", "dismissed"]) }),
		res: res<AdminInviteRequest>(),
		auth: "admin",
	}),

	adminCommunity: e({ method: "GET", path: "/api/v1/admin/community", res: res<AdminCommunity>(), auth: "admin" }),
	adminApproveShare: e({ method: "POST", path: "/api/v1/admin/community/:id/approve", res: res<{ ok: true }>(), auth: "admin" }),
	adminRejectShare: e({ method: "POST", path: "/api/v1/admin/community/:id/reject", body: DecisionBody, res: res<{ ok: true }>(), auth: "admin" }),
	adminTakeDownShare: e({ method: "POST", path: "/api/v1/admin/community/:id/take-down", body: DecisionBody, res: res<{ ok: true }>(), auth: "admin" }),

	// knowledge graph
	graph: e({ method: "GET", path: "/api/v1/graph", res: res<GraphPage>(), auth: "learner" }),
	updateGraphSettings: e({ method: "PATCH", path: "/api/v1/graph/settings", body: GraphSettingsBody, res: res<GraphSettings>(), auth: "learner" }),
	updateGraphRender: e({ method: "PUT", path: "/api/v1/graph/render-settings", body: GraphRenderBody, res: res<RenderSettings>(), auth: "learner" }),
	saveGraphPositions: e({ method: "PUT", path: "/api/v1/graph/positions", body: GraphPositionsBody, res: res<{ ok: true }>(), auth: "learner" }),
	deleteGraphNode: e({ method: "DELETE", path: "/api/v1/graph/nodes/:id", res: res<GraphDeleteResult>(), auth: "learner" }),
	importGraphNotes: e({ method: "POST", path: "/api/v1/graph/import", body: GraphImportBody, res: res<{ sourceId: string }>(), auth: "learner" }),
	deleteGraphSource: e({ method: "DELETE", path: "/api/v1/graph/sources/:id", res: res<GraphDeleteResult>(), auth: "learner" }),
	extractSession: e({ method: "POST", path: "/api/v1/graph/extract", body: GraphExtractBody, res: res<{ queued: boolean }>(), auth: "learner" }),
} as const;

export type Endpoints = typeof endpoints;
export type EndpointName = keyof Endpoints;
export type BodyOf<N extends EndpointName> = Endpoints[N] extends EndpointDef<infer B, unknown> ? (B extends z.ZodType ? z.input<B> : never) : never;
export type ResOf<N extends EndpointName> = Endpoints[N]["res"];

/**
 * Query strings the GET endpoints accept (all optional):
 *   week          ?of=YYYY-MM-DD
 *   notebook      ?q=text&track=<trackId>
 *   chats         ?limit=20&purpose=free&q=word-in-title&track=<trackId>|free
 *   admin*        ?days=30 (7..365)
 *   adminUsers    ?q=email-or-name&plan=steady&cursor=<opaque>
 *   community     ?q=words-in-title-or-description&limit=24&offset=0
 */
export type QueryOf<N extends EndpointName> = N extends "week"
	? { of?: string }
	: N extends "notebook"
		? { q?: string; track?: string }
		: N extends "chats"
			? { limit?: number; purpose?: ChatPurpose; q?: string; track?: string }
			: N extends "community"
				? { q?: string; limit?: number; offset?: number }
				: N extends "adminUsers"
					? { q?: string; plan?: string; cursor?: string }
					: N extends "adminOverview" | "adminRetention" | "adminLearning" | "adminCosts"
						? { days?: number }
						: Record<string, never>;

/** Fill `:params` in a path. */
export function fillPath(path: string, params: Record<string, string> = {}): string {
	return path.replace(/:([a-zA-Z]+)/g, (_, k: string) => {
		const v = params[k];
		if (v === undefined) throw new Error(`missing path param ${k} for ${path}`);
		return encodeURIComponent(v);
	});
}
