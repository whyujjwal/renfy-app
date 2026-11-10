/**
 * The recall drill's file (Renfy): <data>/recall/cards.json, written
 * atomically. A missing or broken file reads as nothing answered yet; a broken
 * one is moved aside before the next save. The data root comes last so tests
 * can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { parseRecallState, type RecallState } from "../core/recall.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";

export function recallFile(root: string = PATHS.data): string {
	return path.join(root, "recall", "cards.json");
}

export function readRecall(root: string = PATHS.data): RecallState {
	try {
		return parseRecallState(JSON.parse(fs.readFileSync(recallFile(root), "utf-8")));
	} catch {
		return { cards: [] };
	}
}

export function writeRecall(state: RecallState, root: string = PATHS.data): void {
	const file = recallFile(root);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	if (fs.existsSync(file)) {
		try {
			JSON.parse(fs.readFileSync(file, "utf-8"));
		} catch {
			const target = path.join(path.dirname(file), `cards.corrupt-${new Date().toISOString().replaceAll(":", "-")}.json`);
			fs.renameSync(file, target);
			console.error(`[recall] ${file} could not be read; moved it to ${target} and started again`);
		}
	}
	writeFileAtomicSync(file, `${JSON.stringify({ version: 1, cards: state.cards }, null, "\t")}\n`);
}
