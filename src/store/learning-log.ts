/**
 * The learning log's file (Renfy): <data>/log/entries.json, written
 * atomically. The data root comes last so tests can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { parseStoredLogEntry, type LogEntry } from "../core/learning-log.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";

export function logFile(root: string = PATHS.data): string {
	return path.join(root, "log", "entries.json");
}

/** Every valid entry, oldest first as stored. A missing or damaged file reads as empty. */
export function readLogEntries(root: string = PATHS.data): LogEntry[] {
	try {
		const raw = JSON.parse(fs.readFileSync(logFile(root), "utf-8")) as { entries?: unknown };
		if (!Array.isArray(raw.entries)) return [];
		return raw.entries.flatMap((e) => {
			const entry = parseStoredLogEntry(e);
			return entry ? [entry] : [];
		});
	} catch {
		return [];
	}
}

export function writeLogEntries(entries: readonly LogEntry[], root: string = PATHS.data): void {
	const file = logFile(root);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	writeFileAtomicSync(file, `${JSON.stringify({ version: 1, entries }, null, "\t")}\n`);
}
