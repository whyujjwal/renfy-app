/**
 * "Your data" (Renfy): a backup of everything in the learner's data folder
 * that is theirs, as one JSON file, built from an explicit allow-list.
 *
 * What goes in: settings.json and the folders chats, courses, course, log,
 * graph, reflections, profile, course-designs and prompts; inside them only
 * .json, .jsonl and .md files. What never goes in, whatever its name: keys,
 * tokens, sign-in or credential files, entitlement.json and usage.jsonl
 * (also never inside the data folder, but refused by name anyway), temp
 * files, symbolic links and anything outside the allow-list. Keys and sign-in
 * files live beside the data folder, not in it, and are never read.
 *
 * Memory: the file is written as a stream, one source file in memory at a
 * time. Limits: a single file over 50 MB is left out and named in
 * `skipped`; the backup stops adding files after 1 GB and says so.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { localDay } from "../core/study.ts";

export const BACKUP_FOLDERS = ["chats", "courses", "course", "log", "graph", "reflections", "profile", "course-designs", "prompts"] as const;
export const BACKUP_FILES = ["settings.json"] as const;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 1024 * 1024 * 1024;
const MAX_DEPTH = 4;
const EXTENSIONS = new Set([".json", ".jsonl", ".md"]);
/** Names that are never exported, even inside an allowed folder. */
const SECRET_NAME = /(auth|credential|token|secret|password|entitlement|usage\.jsonl|api[-_]?key|\.key$|\.pem$|\.tmp-)/i;

export interface BackupEntry {
	/** Path inside the data folder, with forward slashes. */
	rel: string;
	abs: string;
	size: number;
}

export function backupFileName(now: Date): string {
	return `renfy-backup-${localDay(now)}.json`;
}

function allowedFile(name: string): boolean {
	return EXTENSIONS.has(path.extname(name).toLowerCase()) && !SECRET_NAME.test(name);
}

function walk(dir: string, rel: string, depth: number, out: BackupEntry[]): void {
	let names: string[];
	try {
		names = fs.readdirSync(dir).sort();
	} catch {
		return;
	}
	for (const name of names) {
		const abs = path.join(dir, name);
		let stat: fs.Stats;
		try {
			stat = fs.lstatSync(abs);
		} catch {
			continue;
		}
		if (stat.isSymbolicLink()) continue;
		if (stat.isDirectory()) {
			if (depth < MAX_DEPTH && !SECRET_NAME.test(name)) walk(abs, `${rel}/${name}`, depth + 1, out);
		} else if (stat.isFile() && allowedFile(name)) {
			out.push({ rel: `${rel}/${name}`, abs, size: stat.size });
		}
	}
}

/** Every file the backup would hold, in a stable order. */
export function listBackupEntries(root: string = PATHS.data): BackupEntry[] {
	const out: BackupEntry[] = [];
	for (const name of BACKUP_FILES) {
		const abs = path.join(root, name);
		try {
			const stat = fs.lstatSync(abs);
			if (stat.isFile() && !stat.isSymbolicLink() && allowedFile(name)) out.push({ rel: name, abs, size: stat.size });
		} catch {
			// not there yet
		}
	}
	for (const folder of BACKUP_FOLDERS) {
		const abs = path.join(root, folder);
		try {
			if (!fs.lstatSync(abs).isDirectory()) continue;
		} catch {
			continue;
		}
		walk(abs, folder, 1, out);
	}
	return out;
}

/** One file as the backup holds it: parsed JSON when it parses, its text otherwise. */
function entryJson(e: BackupEntry): string {
	const text = fs.readFileSync(e.abs, "utf-8");
	if (e.rel.endsWith(".json")) {
		try {
			return JSON.stringify({ json: JSON.parse(text) });
		} catch {
			// kept as text so nothing is lost
		}
	}
	return JSON.stringify({ text });
}

/** The backup as pieces of JSON text, one file read at a time. */
export function* backupChunks(root: string = PATHS.data, now: Date = new Date()): Generator<string> {
	const entries = listBackupEntries(root);
	const skipped: { file: string; reason: string }[] = [];
	const kept: BackupEntry[] = [];
	let total = 0;
	for (const e of entries) {
		if (e.size > MAX_FILE_BYTES) skipped.push({ file: e.rel, reason: "larger than 50 MB" });
		else if (total + e.size > MAX_TOTAL_BYTES) skipped.push({ file: e.rel, reason: "the backup reached 1 GB" });
		else {
			kept.push(e);
			total += e.size;
		}
	}
	yield `{\n"app": "Renfy",\n"kind": "backup",\n"version": 1,\n"createdAt": ${JSON.stringify(now.toISOString())},\n"skipped": ${JSON.stringify(skipped)},\n"files": {`;
	let first = true;
	for (const e of kept) {
		let body: string;
		try {
			body = entryJson(e);
		} catch {
			skipped.push({ file: e.rel, reason: "could not be read" });
			continue;
		}
		yield `${first ? "\n" : ",\n"}${JSON.stringify(e.rel)}: ${body}`;
		first = false;
	}
	yield "\n}\n}\n";
}

/** The backup as a web stream (a chunk per file). */
export function backupStream(root: string = PATHS.data, now: Date = new Date()): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const chunks = backupChunks(root, now);
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			const next = chunks.next();
			if (next.done) controller.close();
			else controller.enqueue(encoder.encode(next.value));
		},
		cancel() {
			chunks.return(undefined);
		},
	});
}
