/**
 * THE LEARNING LOG (Renfy learning centre): anything the learner studied that
 * Renfy did not see, written down by hand — a chapter read, a lecture
 * watched, a project built. Entries count toward the streak, this week's
 * time, a track's activity and the Progress timeline. Pure: parsing and
 * grouping; the file lives in src/store/learning-log.ts.
 */
import { isCourseId } from "./course.ts";
import { localDay } from "./study.ts";

export type LogKind = "read" | "watch" | "practice" | "build" | "other";
export const LOG_KINDS: readonly LogKind[] = ["read", "watch", "practice", "build", "other"];

/** How a kind is named to the learner. */
export const LOG_KIND_LABELS: Record<LogKind, string> = {
	read: "Read",
	watch: "Watched",
	practice: "Practiced",
	build: "Built",
	other: "Other",
};

export const LOG_WHAT_MAX = 200;
export const LOG_MINUTES_MAX = 600;
export const LOG_TAKEAWAY_MAX = 500;
/** Quick picks the log form offers, in minutes. */
export const LOG_MINUTE_CHOICES = [10, 20, 30, 45, 60, 90] as const;

export interface LogEntry {
	id: string;
	/** When it was logged (ISO). */
	at: string;
	/** The local day it counts for (YYYY-MM-DD). */
	day: string;
	kind: LogKind;
	what: string;
	minutes?: number;
	/** A track (course id) it belongs to. */
	trackId?: string;
	takeaway?: string;
}

/** The fields a learner controls; the rest (id, at, day) are set by Renfy. */
export type LogFields = Pick<LogEntry, "kind" | "what"> & Partial<Pick<LogEntry, "minutes" | "trackId" | "takeaway">>;

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isLogKind(v: unknown): v is LogKind {
	return typeof v === "string" && (LOG_KINDS as readonly string[]).includes(v);
}

/**
 * Read a log form (POST body). `what` is required; the kind defaults to
 * "other"; empty optional fields are left out. Errors are plain sentences.
 * `now` is unused today but kept so a later "logged for yesterday" field has
 * somewhere to check against.
 */
export function parseLogInput(body: unknown, _now: Date): LogFields | { error: string } {
	if (!isRecord(body)) return { error: "Say what you did." };
	if (typeof body.what !== "string" || body.what.trim() === "") return { error: "Say what you did." };
	const what = body.what.trim();
	if (what.length > LOG_WHAT_MAX) return { error: `Keep it to ${LOG_WHAT_MAX} characters or fewer.` };

	let kind: LogKind = "other";
	if (body.kind !== undefined && body.kind !== null && body.kind !== "") {
		if (!isLogKind(body.kind)) return { error: "Pick a kind: read, watch, practice, build or other." };
		kind = body.kind;
	}

	let minutes: number | undefined;
	if (body.minutes !== undefined && body.minutes !== null && body.minutes !== "") {
		if (typeof body.minutes !== "number" || !Number.isFinite(body.minutes)) return { error: `Minutes must be a number between 1 and ${LOG_MINUTES_MAX}.` };
		if (!Number.isInteger(body.minutes)) return { error: "Minutes must be a whole number." };
		if (body.minutes < 1 || body.minutes > LOG_MINUTES_MAX) return { error: `Minutes must be between 1 and ${LOG_MINUTES_MAX}.` };
		minutes = body.minutes;
	}

	let trackId: string | undefined;
	if (body.trackId !== undefined && body.trackId !== null && body.trackId !== "") {
		if (!isCourseId(body.trackId)) return { error: "That isn’t a track." };
		trackId = body.trackId;
	}

	let takeaway: string | undefined;
	if (body.takeaway !== undefined && body.takeaway !== null) {
		if (typeof body.takeaway !== "string") return { error: "The takeaway must be text." };
		const t = body.takeaway.trim();
		if (t.length > LOG_TAKEAWAY_MAX) return { error: `Keep the takeaway to ${LOG_TAKEAWAY_MAX} characters or fewer.` };
		if (t) takeaway = t;
	}

	return { kind, what, ...(minutes !== undefined ? { minutes } : {}), ...(trackId ? { trackId } : {}), ...(takeaway ? { takeaway } : {}) };
}

/** Rebuild a stored entry, or null when it is not a valid one. */
export function parseStoredLogEntry(raw: unknown): LogEntry | null {
	if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "" || typeof raw.at !== "string" || Number.isNaN(Date.parse(raw.at))) return null;
	const fields = parseLogInput(raw, new Date());
	if ("error" in fields) return null;
	const day = typeof raw.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : localDay(raw.at);
	return { id: raw.id, at: raw.at, day, ...fields };
}

export interface LogDay {
	day: string;
	entries: LogEntry[];
}

/** Entries grouped by day, the newest day first and the newest entry first inside it. */
export function groupLogByDay(entries: readonly LogEntry[]): LogDay[] {
	const byDay = new Map<string, LogEntry[]>();
	for (const e of entries) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
	return [...byDay.entries()]
		.sort(([a], [b]) => b.localeCompare(a))
		.map(([day, list]) => ({ day, entries: [...list].sort((a, b) => b.at.localeCompare(a.at)) }));
}
