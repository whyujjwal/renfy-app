/**
 * The learning log (Renfy learning centre): the parse rules, the store round
 * trip on a temp root, and the /api/log handlers on a temp data folder.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-log-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const core = await import("../src/core/learning-log.ts");
const store = await import("../src/store/learning-log.ts");
const server = await import("../src/server/learning-log.ts");
const courses = await import("../src/store/courses.ts");
const { parseCourseDefinition } = await import("../src/core/course.ts");
const collection = await import("../app/api/log/route.ts");
const item = await import("../app/api/log/[id]/route.ts");

const NOW = new Date("2026-11-09T12:00:00.000Z");

describe("parseLogInput", () => {
	it("accepts a plain entry and trims the text", () => {
		const r = core.parseLogInput({ what: "  Read about attention  ", kind: "read", minutes: 30, takeaway: " Queries ask, keys answer. " }, NOW);
		assert.deepEqual(r, { what: "Read about attention", kind: "read", minutes: 30, takeaway: "Queries ask, keys answer." });
	});

	it("defaults the kind to other and leaves out empty optional fields", () => {
		const r = core.parseLogInput({ what: "Walked through a proof", minutes: "", takeaway: "  ", trackId: "" }, NOW);
		assert.deepEqual(r, { what: "Walked through a proof", kind: "other" });
	});

	it("says plainly what is wrong", () => {
		const err = (body: unknown) => {
			const r = core.parseLogInput(body, NOW);
			assert.ok("error" in r, JSON.stringify(body));
			return r.error;
		};
		assert.match(err(null), /what you did/i);
		assert.match(err({ what: "   " }), /what you did/i);
		assert.match(err({ what: "x".repeat(201) }), /200/);
		assert.match(err({ what: "ok", kind: "dance" }), /kind/i);
		assert.match(err({ what: "ok", minutes: 0 }), /1 and 600/);
		assert.match(err({ what: "ok", minutes: 601 }), /1 and 600/);
		assert.match(err({ what: "ok", minutes: 2.5 }), /whole/i);
		assert.match(err({ what: "ok", takeaway: "y".repeat(501) }), /500/);
		assert.match(err({ what: "ok", trackId: 7 }), /track/i);
	});

	it("labels the kinds the way learners see them", () => {
		assert.deepEqual(core.LOG_KINDS.map((k) => core.LOG_KIND_LABELS[k]), ["Read", "Watched", "Practised", "Built", "Other"]);
	});
});

describe("groupLogByDay", () => {
	it("groups newest day first, newest entry first within a day", () => {
		const entry = (id: string, at: string, day: string) => ({ id, at, day, kind: "read" as const, what: id });
		const groups = core.groupLogByDay([
			entry("a", "2026-11-07T09:00:00.000Z", "2026-11-07"),
			entry("b", "2026-11-09T09:00:00.000Z", "2026-11-09"),
			entry("c", "2026-11-09T11:00:00.000Z", "2026-11-09"),
		]);
		assert.deepEqual(groups.map((g) => [g.day, g.entries.map((e) => e.id)]), [["2026-11-09", ["c", "b"]], ["2026-11-07", ["a"]]]);
	});
});

describe("log store", () => {
	it("round-trips entries on a temp root and survives a damaged file", () => {
		const root = path.join(tmp, "store-root");
		assert.deepEqual(store.readLogEntries(root), []);
		const entry = { id: "l-1", at: NOW.toISOString(), day: "2026-11-09", kind: "watch" as const, what: "A lecture", minutes: 45 };
		store.writeLogEntries([entry], root);
		assert.deepEqual(store.readLogEntries(root), [entry]);
		assert.ok(fs.existsSync(path.join(root, "log", "entries.json")));
	});

	it("reads a missing file as an empty list and creates nothing", () => {
		const root = path.join(tmp, "store-missing");
		assert.deepEqual(store.readLogEntries(root), []);
		assert.equal(fs.existsSync(path.join(root, "log")), false);
	});

	it("moves a damaged file aside before the next write, keeping its bytes", () => {
		const root = path.join(tmp, "store-corrupt");
		const file = path.join(root, "log", "entries.json");
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, "{not json");
		assert.deepEqual(store.readLogEntries(root), []);
		const errors: string[] = [];
		const original = console.error;
		console.error = (...args: unknown[]) => void errors.push(args.join(" "));
		const entry = { id: "l-new", at: NOW.toISOString(), day: "2026-11-09", kind: "read" as const, what: "Fresh start" };
		try {
			server.createLogEntry({ what: "Fresh start" }, NOW, root);
		} finally {
			console.error = original;
		}
		const aside = fs.readdirSync(path.dirname(file)).filter((f) => /^entries\.corrupt-.*\.json$/.test(f));
		assert.equal(aside.length, 1);
		assert.ok(!aside[0]!.includes(":"));
		assert.equal(fs.readFileSync(path.join(path.dirname(file), aside[0]!), "utf-8"), "{not json");
		assert.deepEqual(store.readLogEntries(root).map((e) => e.what), [entry.what]);
		assert.equal(errors.length, 1);
		assert.ok(errors[0]!.includes(aside[0]!) && errors[0]!.includes("entries.json"));
	});

	it("keeps entries that are not valid on disk through a create and a delete", () => {
		const root = path.join(tmp, "store-keep");
		const file = path.join(root, "log", "entries.json");
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const ok = { id: "ok", at: NOW.toISOString(), day: "2026-11-09", kind: "read", what: "Fine" };
		const future = { id: "future", at: NOW.toISOString(), day: "2026-11-09", kind: "teleport", what: "From a newer build" };
		fs.writeFileSync(file, JSON.stringify({ version: 1, entries: [ok, future, 5] }));
		const created = server.createLogEntry({ what: "Second" }, NOW, root);
		assert.ok(created.ok);
		assert.equal(server.deleteLogEntry("ok", root).ok, true);
		const raw = JSON.parse(fs.readFileSync(file, "utf-8")) as { entries: unknown[] };
		assert.ok(raw.entries.some((e) => JSON.stringify(e) === JSON.stringify(future)));
		assert.ok(raw.entries.includes(5));
		assert.equal(raw.entries.length, 3);
		assert.deepEqual(store.readLogEntries(root).map((e) => e.what), ["Second"]);
	});

	it("leaves entries that are not valid out of the views", () => {
		const root = path.join(tmp, "store-bad");
		fs.mkdirSync(path.join(root, "log"), { recursive: true });
		fs.writeFileSync(
			path.join(root, "log", "entries.json"),
			JSON.stringify({ version: 1, entries: [{ id: "ok", at: NOW.toISOString(), day: "2026-11-09", kind: "read", what: "Fine" }, { id: "bad", what: "" }, 5] }),
		);
		assert.deepEqual(store.readLogEntries(root).map((e) => e.id), ["ok"]);
	});
});

describe("log server and API", () => {
	courses.writeStoredCourse(
		parseCourseDefinition({
			id: "c-la000001",
			code: "LA",
			title: "Linear Algebra",
			origin: "designed",
			materials: [],
			sections: [{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Vectors", isIntro: false, words: 0, minutes: 30 }],
		}),
	);

	const post = (body: unknown) => collection.POST(new Request("http://x/api/log", { method: "POST", body: JSON.stringify(body) }));

	it("creates, lists newest first, filters by day, updates and deletes", async () => {
		const first = await post({ what: "Read chapter 3", kind: "read", minutes: 20, trackId: "c-la000001" });
		assert.equal(first.status, 201);
		const created = (await first.json()) as { id: string; kind: string; trackId: string };
		assert.equal(created.kind, "read");
		assert.equal(created.trackId, "c-la000001");

		await post({ what: "Built a toy parser", kind: "build" });
		const list = (await (await collection.GET(new Request("http://x/api/log"))).json()) as { entries: { what: string }[] };
		assert.equal(list.entries.length, 2);
		assert.equal(list.entries[0]!.what, "Built a toy parser");

		const none = (await (await collection.GET(new Request("http://x/api/log?from=2999-01-01"))).json()) as { entries: unknown[] };
		assert.equal(none.entries.length, 0);

		const patched = await item.PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify({ takeaway: "Rank matters." }) }), { params: Promise.resolve({ id: created.id }) });
		assert.equal(patched.status, 200);
		const body = (await patched.json()) as { takeaway: string; what: string; minutes: number };
		assert.equal(body.takeaway, "Rank matters.");
		assert.equal(body.what, "Read chapter 3");
		assert.equal(body.minutes, 20);

		const gone = await item.DELETE(new Request("http://x", { method: "DELETE" }), { params: Promise.resolve({ id: created.id }) });
		assert.equal(gone.status, 204);
		assert.equal(server.listLogEntries().length, 1);
	});

	it("answers 400 and 404 with a plain error", async () => {
		const bad = await post({ what: "" });
		assert.equal(bad.status, 400);
		assert.match(((await bad.json()) as { error: string }).error, /what you did/i);
		const noTrack = await post({ what: "Studied", trackId: "c-nope0000" });
		assert.equal(noTrack.status, 400);
		assert.match(((await noTrack.json()) as { error: string }).error, /track/i);
		const badJson = await collection.POST(new Request("http://x/api/log", { method: "POST", body: "nope" }));
		assert.equal(badJson.status, 400);
		const badPatch = await item.PATCH(new Request("http://x", { method: "PATCH", body: "nope" }), { params: Promise.resolve({ id: "l-missing" }) });
		assert.equal(badPatch.status, 400);
		assert.deepEqual(await badPatch.json(), { error: "Send the changes as JSON." });
		const missing = await item.PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify({ what: "x" }) }), { params: Promise.resolve({ id: "l-missing" }) });
		assert.equal(missing.status, 404);
		const missingDelete = await item.DELETE(new Request("http://x", { method: "DELETE" }), { params: Promise.resolve({ id: "l-missing" }) });
		assert.equal(missingDelete.status, 404);
	});
});
