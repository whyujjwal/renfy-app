/**
 * The learning log's operations (Renfy): list, create, update, delete.
 * Composes src/core/learning-log.ts with src/store/learning-log.ts and checks
 * that a named track exists. The data root comes last so tests can use a
 * temp folder.
 */
import { randomBytes } from "node:crypto";
import { PATHS } from "../../config.ts";
import { parseLogInput, type LogEntry } from "../core/learning-log.ts";
import { localDay } from "../core/study.ts";
import { readLogEntries, writeLogEntries } from "../store/learning-log.ts";
import { availableCourses } from "./courses.ts";
import { republishProfile } from "./profile.ts";

export type LogOutcome = { ok: true; entry: LogEntry } | { ok: false; status: 400 | 404; error: string };
export type LogRemoveOutcome = { ok: true } | { ok: false; status: 404; error: string };

/** Entries newest first, optionally only those on days from..to (inclusive, YYYY-MM-DD). */
export function listLogEntries(opts: { from?: string; to?: string } = {}, root: string = PATHS.data): LogEntry[] {
	return readLogEntries(root)
		.filter((e) => (!opts.from || e.day >= opts.from) && (!opts.to || e.day <= opts.to))
		.sort((a, b) => b.at.localeCompare(a.at));
}

function trackError(trackId: string | undefined): string | null {
	if (!trackId) return null;
	return availableCourses({ includeArchived: true }).some((c) => c.id === trackId) ? null : "That track doesn’t exist.";
}

export function createLogEntry(body: unknown, now: Date = new Date(), root: string = PATHS.data): LogOutcome {
	const fields = parseLogInput(body, now);
	if ("error" in fields) return { ok: false, status: 400, error: fields.error };
	const missing = trackError(fields.trackId);
	if (missing) return { ok: false, status: 400, error: missing };
	const entry: LogEntry = { id: `l-${randomBytes(6).toString("hex")}`, at: now.toISOString(), day: localDay(now), ...fields };
	writeLogEntries([...readLogEntries(root), entry], root);
	republishProfile();
	return { ok: true, entry };
}

/**
 * Change an entry. The body may hold any of the form's fields; the others
 * stay as they were. A null or "" clears minutes, track or takeaway.
 */
export function updateLogEntry(id: string, body: unknown, now: Date = new Date(), root: string = PATHS.data): LogOutcome {
	const entries = readLogEntries(root);
	const index = entries.findIndex((e) => e.id === id);
	if (index < 0) return { ok: false, status: 404, error: "No such entry." };
	const old = entries[index]!;
	const change = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
	const fields = parseLogInput(
		{ kind: old.kind, what: old.what, minutes: old.minutes, trackId: old.trackId, takeaway: old.takeaway, ...change },
		now,
	);
	if ("error" in fields) return { ok: false, status: 400, error: fields.error };
	if (fields.trackId !== old.trackId) {
		const missing = trackError(fields.trackId);
		if (missing) return { ok: false, status: 400, error: missing };
	}
	const entry: LogEntry = { id: old.id, at: old.at, day: old.day, ...fields };
	writeLogEntries(entries.map((e, i) => (i === index ? entry : e)), root);
	republishProfile();
	return { ok: true, entry };
}

export function deleteLogEntry(id: string, root: string = PATHS.data): LogRemoveOutcome {
	const entries = readLogEntries(root);
	if (!entries.some((e) => e.id === id)) return { ok: false, status: 404, error: "No such entry." };
	writeLogEntries(entries.filter((e) => e.id !== id), root);
	republishProfile();
	return { ok: true };
}
