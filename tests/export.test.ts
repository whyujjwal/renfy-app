/**
 * "Your data" backup (Renfy): built from an allow-list, so keys, tokens,
 * sign-in files, entitlement.json, usage.jsonl, temp files and symlinks never
 * leave; and the notebook as Markdown grouped by track.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { backupChunks, listBackupEntries, backupFileName } from "../src/server/export.ts";
import { notebookMarkdown } from "../src/core/notebook-export.ts";
import { buildNotebook } from "../src/core/notebook.ts";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";

function sample() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-export-"));
	const w = (rel: string, text: string) => {
		fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		fs.writeFileSync(path.join(root, rel), text);
	};
	w("settings.json", '{"version":1}');
	w("chats/a.json", '{"id":"a","messages":[]}');
	w("chats/broken.json", "{not json");
	w("log/entries.json", '{"entries":[]}');
	w("graph/nodes.jsonl", '{"n":1}\n{"n":2}\n');
	w("reflections/2026-11-09.json", '{"text":"ok"}');
	w("auth.json", '{"anthropic":"sk-SECRET"}');
	w("chatgpt-credentials.json", "SECRET");
	w("entitlement.json", '{"plan":"x"}');
	w("usage.jsonl", "SECRET\n");
	w("chats/my-token.json", "SECRET");
	w("chats/a.json.tmp-123", "SECRET");
	w("courses/usage.jsonl", "SECRET");
	w("jobs/j.json", "SECRET");
	w("graph/model.bin", "SECRET");
	fs.writeFileSync(path.join(os.tmpdir(), "renfy-outside-secret.json"), "SECRET");
	fs.symlinkSync(path.join(os.tmpdir(), "renfy-outside-secret.json"), path.join(root, "chats", "link.json"));
	return root;
}

describe("backup", () => {
	it("holds only the allow-listed files", () => {
		const root = sample();
		const rels = listBackupEntries(root).map((e) => e.rel);
		assert.deepEqual(rels, ["settings.json", "chats/a.json", "chats/broken.json", "log/entries.json", "graph/nodes.jsonl", "reflections/2026-11-09.json"].sort((a, b) => rels.indexOf(a) - rels.indexOf(b)));
		assert.equal(rels.length, 6);
	});
	it("never contains a secret, a symlink target or a temp file", () => {
		const text = [...backupChunks(sample(), new Date(2026, 10, 9))].join("");
		assert.ok(!text.includes("SECRET"));
		assert.ok(!text.includes("sk-"));
		const parsed = JSON.parse(text) as { files: Record<string, { json?: unknown; text?: string }>; version: number };
		assert.equal(parsed.version, 1);
		assert.deepEqual(parsed.files["chats/a.json"], { json: { id: "a", messages: [] } });
		assert.equal(parsed.files["chats/broken.json"]!.text, "{not json");
		assert.equal(parsed.files["graph/nodes.jsonl"]!.text, '{"n":1}\n{"n":2}\n');
	});
	it("is a valid file for an empty folder and names itself by day", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-export-empty-"));
		assert.deepEqual((JSON.parse([...backupChunks(root)].join("")) as { files: object }).files, {});
		assert.equal(backupFileName(new Date(2026, 10, 9)), "renfy-backup-2026-11-09.json");
	});
});

describe("notebook as Markdown", () => {
	it("groups takeaways by track", () => {
		const c = parseCourseDefinition({ id: "c-la000001", code: "LA", title: "Linear Algebra", origin: "designed", materials: [], sections: [{ id: "1.1", chapter: 1, chapterTitle: "S", title: "Vectors", isIntro: false, words: 0, minutes: 30 }] });
		const p = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Tip to tail." }, new Date(2026, 10, 4, 10));
		const view = buildNotebook({ courses: [buildCourseView(c, p, [], "2026-11-09")], log: [{ id: "l", at: new Date(2026, 10, 5).toISOString(), day: "2026-11-05", kind: "read", what: "A book", takeaway: "Loose idea." }] });
		const md = notebookMarkdown(view, new Date(2026, 10, 9));
		assert.match(md, /^# My Renfy notebook/);
		assert.match(md, /## Linear Algebra\n- Tip to tail\. \(Section 1\.1: Vectors, Wed 4 Nov\)/);
		assert.match(md, /## Other study\n- Loose idea\./);
		assert.match(notebookMarkdown(buildNotebook({ courses: [], log: [] }), new Date()), /Nothing written yet/);
	});
});
