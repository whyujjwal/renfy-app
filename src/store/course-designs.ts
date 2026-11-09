/**
 * Course design records (Renfy): one JSON file per design under
 * <data>/course-designs/<id>.json. Every function takes the data root last
 * so tests can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import type { CourseDefinition } from "../core/course.ts";
import type { DesignInput } from "../core/course-design.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";

export type DesignStatus = "running" | "ready" | "error" | "cancelled" | "accepted";

export interface DesignActivity {
	at: string;
	text: string;
}

export interface DesignRecord {
	id: string;
	status: DesignStatus;
	input: DesignInput;
	/** The saved course this design changes, for a revision. */
	reviseCourseId?: string;
	/** What the learner asked to change, for a revision. */
	feedback?: string;
	/** The last 40 things the designer did, in plain words. */
	activity: DesignActivity[];
	plan?: CourseDefinition;
	error?: string;
	createdAt: string;
	updatedAt: string;
	/** The course saved when the learner accepted the plan. */
	courseId?: string;
}

const DESIGN_ID = /^[a-z0-9_-]{1,40}$/;

export function isDesignId(id: unknown): id is string {
	return typeof id === "string" && DESIGN_ID.test(id);
}

export function designsDir(root: string = PATHS.data): string {
	return path.join(root, "course-designs");
}

function designFile(id: string, root: string): string {
	if (!isDesignId(id)) throw new Error("Not a design id");
	return path.join(designsDir(root), `${id}.json`);
}

export function writeDesign(record: DesignRecord, root: string = PATHS.data): void {
	const file = designFile(record.id, root);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	writeFileAtomicSync(file, `${JSON.stringify(record, null, "\t")}\n`);
}

/** One design, or null when it is missing or unreadable. */
export function readDesign(id: string, root: string = PATHS.data): DesignRecord | null {
	if (!isDesignId(id)) return null;
	try {
		const raw = JSON.parse(fs.readFileSync(designFile(id, root), "utf-8")) as DesignRecord;
		return raw && raw.id === id && typeof raw.status === "string" && Array.isArray(raw.activity) ? raw : null;
	} catch {
		return null;
	}
}

/** Every readable design, newest first. */
export function listDesigns(root: string = PATHS.data): DesignRecord[] {
	let names: string[];
	try {
		names = fs.readdirSync(designsDir(root));
	} catch {
		return [];
	}
	return names
		.filter((n) => n.endsWith(".json"))
		.map((n) => readDesign(n.slice(0, -".json".length), root))
		.filter((d): d is DesignRecord => d !== null)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
