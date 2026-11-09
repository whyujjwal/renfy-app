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

type RawFile = { kind: "missing" } | { kind: "damaged" } | { kind: "ok"; entries: unknown[] };

function readRaw(root: string): RawFile {
	let text: string;
	try {
		text = fs.readFileSync(logFile(root), "utf-8");
	} catch {
		return { kind: "missing" };
	}
	try {
		const parsed = JSON.parse(text) as { entries?: unknown } | null;
		if (parsed && typeof parsed === "object" && Array.isArray(parsed.entries)) return { kind: "ok", entries: parsed.entries };
	} catch {
		// falls through: not JSON
	}
	return { kind: "damaged" };
}

/**
 * Every valid entry, oldest first as stored. A missing or damaged file reads
 * as empty (a damaged one is moved aside on the next write). Entries that
 * parse but fail today's validation are left out here and kept on disk.
 */
export function readLogEntries(root: string = PATHS.data): LogEntry[] {
	const raw = readRaw(root);
	if (raw.kind !== "ok") return [];
	return raw.entries.flatMap((e) => {
		const entry = parseStoredLogEntry(e);
		return entry ? [entry] : [];
	});
}

/** Move an unreadable file out of the way so a save can never overwrite it. */
function moveDamagedAside(file: string): void {
	const stamp = new Date().toISOString().replaceAll(":", "-");
	const dir = path.dirname(file);
	let target = path.join(dir, `entries.corrupt-${stamp}.json`);
	for (let n = 2; fs.existsSync(target); n++) target = path.join(dir, `entries.corrupt-${stamp}-${n}.json`);
	fs.renameSync(file, target);
	console.error(`[learning log] ${file} could not be read; moved it to ${target} and started a new log`);
}

/**
 * Save the valid entries. Entries already on disk that fail validation are
 * written back unchanged, and a file that is not JSON is moved aside first.
 */
export function writeLogEntries(entries: readonly LogEntry[], root: string = PATHS.data): void {
	const file = logFile(root);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const raw = readRaw(root);
	if (raw.kind === "damaged") moveDamagedAside(file);
	const kept = raw.kind === "ok" ? raw.entries.filter((e) => parseStoredLogEntry(e) === null) : [];
	writeFileAtomicSync(file, `${JSON.stringify({ version: 1, entries: [...entries, ...kept] }, null, "\t")}\n`);
}
