/**
 * Week reflections (Renfy): <data>/reflections/<week-start>.json, one small
 * file per week, written atomically. A missing or damaged file reads as no
 * reflection. The data root comes last so tests can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { cleanReflection } from "../core/week-review.ts";
import { removeLeftoverTemps, writeFileAtomicSync } from "./atomic-write.ts";

const WEEK = /^\d{4}-\d{2}-\d{2}$/;

export function reflectionsDir(root: string = PATHS.data): string {
	return path.join(root, "reflections");
}

function file(week: string, root: string): string {
	if (!WEEK.test(week)) throw new Error("Not a week start");
	return path.join(reflectionsDir(root), `${week}.json`);
}

export function readReflection(week: string, root: string = PATHS.data): string {
	try {
		const parsed = JSON.parse(fs.readFileSync(file(week, root), "utf-8")) as { text?: unknown } | null;
		return cleanReflection(parsed?.text);
	} catch {
		return "";
	}
}

/** Save the text; empty text removes the file. Returns what was kept. */
export function writeReflection(week: string, text: unknown, root: string = PATHS.data): string {
	const clean = cleanReflection(text);
	const target = file(week, root);
	if (clean === "") {
		fs.rmSync(target, { force: true });
		removeLeftoverTemps(target);
		return "";
	}
	fs.mkdirSync(path.dirname(target), { recursive: true });
	writeFileAtomicSync(target, `${JSON.stringify({ version: 1, week, text: clean, updatedAt: new Date().toISOString() }, null, "\t")}\n`);
	return clean;
}
