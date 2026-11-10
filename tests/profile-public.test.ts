/** The public profile file: exactly the allowed fields, only while switched on. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-profile-public-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const { publicProfile, EMPTY_PROFILE_SETTINGS } = await import("../src/core/profile.ts");
type ProfileView = import("../src/core/profile.ts").ProfileView;
const store = await import("../src/store/profile.ts");
const server = await import("../src/server/profile.ts");

const topic = (i: number, trackId = "t1") => ({
	id: `${trackId}:${i}`, trackId, name: `Topic ${i}`, sections: 5, finished: 3,
	strength: 0.123456 + i / 100, marker: i === 0 ? 0.666666 : null, label: "solid" as const, fadesOn: "2026-12-01",
});

function sampleView(topicCount = 3): ProfileView {
	return {
		builtOn: "2026-11-10",
		since: "2026-01",
		topics: [
			...Array.from({ length: topicCount }, (_, i) => topic(i)),
			{ ...topic(99, "t2"), name: "Hidden topic" },
		],
		calibration: { sentence: "Well calibrated: when I say I'm very sure, I'm right about 9 times in 10." },
		calibrationHint: null,
		tracks: [
			{ id: "t1", title: "Python", done: 3, total: 9, line: "Section 4 of 9.", lastActiveOn: "2026-11-09" },
			{ id: "t2", title: "Hidden track", done: 1, total: 4, line: "Section 2 of 4.", lastActiveOn: null },
		],
		takeaways: [
			{ id: "t1:1.1", text: "Broadcasting stretches the smaller tensor.", section: "Broadcasting", on: "2026-11-08" },
			{ id: "t1:1.2", text: "Unshared thought, logged reading.", section: "Loops", on: "2026-11-07" },
			{ id: "t2:1.1", text: "From the hidden track.", section: "Hidden sec", on: "2026-11-06" },
		],
		days: [{ day: "2026-11-09", level: 1 }, { day: "2026-11-10", level: 2 }],
		hoursPerWeek: 4.5,
	};
}
// Strings that must never appear.
const GOT10 = [{ trackId: "t1", results: Array.from({ length: 10 }, () => ({ sure: 3 as const, verdict: "got" as const })) }];
const SECRETS = ["chat_abc", "Review of Python", "t1:", "t2:", "logged reading", "@example.com", "Hidden track", "Hidden topic", "From the hidden track", "Unshared thought"];
const on = (over = {}) => ({ ...EMPTY_PROFILE_SETTINGS, name: "Ujjwal", public: true, ...over });

describe("publicProfile", () => {
	it("only the named fields are published", () => {
		const p = publicProfile(sampleView(), on(), GOT10);
		assert.deepEqual(Object.keys(p).sort(), ["bio", "builtOn", "calibration", "days", "hoursPerWeek", "map", "name", "since", "topics", "tracks", "version"].sort());
		assert.deepEqual(Object.keys(p.topics![0]!).sort(), ["fadesOn", "label", "marker", "name", "sections", "strength", "track", "trackName"]);
		assert.deepEqual(Object.keys(p.tracks![0]!).sort(), ["done", "lastActiveOn", "line", "title", "total"]);
		assert.deepEqual(Object.keys(p.days![0]!).sort(), ["day", "level"]);
		assert.equal(p.version, 1);
		assert.equal(p.map, true);
	});
	it("takeaway items carry only text, section and day", () => {
		const p = publicProfile(sampleView(), on({ sharedTakeaways: ["t1:1.1"] }));
		assert.deepEqual(Object.keys(p.takeaways![0]!).sort(), ["on", "section", "text"]);
	});
	it("rounds strength and marker to two decimals and indexes topics by track", () => {
		const p = publicProfile(sampleView(), on({ hiddenTracks: [] }));
		assert.equal(p.topics![0]!.strength, 0.12);
		assert.equal(p.topics![0]!.marker, 0.67);
		assert.equal(p.topics![0]!.track, 0);
		assert.equal(p.topics!.find((t) => t.name === "Hidden topic")!.track, 1);
	});
	it("nothing private can ride along", () => {
		const text = JSON.stringify(publicProfile(sampleView(), on({ name: "U", hiddenTracks: ["t2"], sharedTakeaways: ["t1:1.1", "t2:1.1"] }), GOT10));
		for (const secret of SECRETS.filter((s) => s !== "Review of Python")) assert.ok(!text.includes(secret), secret);
		assert.ok(!text.includes("chat_"));
	});
	it("a field added to the private view later does not leak", () => {
		const view = { ...sampleView(), reviewNotes: "Review of Python: chat_abc", extra: "@example.com" } as ProfileView;
		view.tracks = view.tracks.map((t) => ({ ...t, chatIds: ["chat_abc"], id: t.id })) as ProfileView["tracks"];
		const p = publicProfile(view, on());
		const text = JSON.stringify(p);
		assert.ok(!text.includes("chat_abc") && !text.includes("Review of") && !text.includes("@example.com"));
		assert.deepEqual(Object.keys(p.tracks![0]!).sort(), ["done", "lastActiveOn", "line", "title", "total"]);
	});
	it("hidden blocks, hidden tracks and unshared takeaways are left out", () => {
		const p = publicProfile(sampleView(), on({ name: "U", hide: ["calendar", "map"], hiddenTracks: ["t2"], sharedTakeaways: ["t1:1.1", "t2:1.1"] }));
		assert.equal(p.days, undefined);
		assert.equal(p.map, undefined);
		assert.ok(p.tracks!.every((t) => t.title !== "Hidden track"));
		assert.ok(p.topics!.every((t) => t.name !== "Hidden topic"));
		assert.deepEqual(p.takeaways!.map((t) => t.text), ["Broadcasting stretches the smaller tensor."]);
	});
	it("hidden blocks leave their keys out entirely", () => {
		const p = publicProfile(sampleView(), on({ hide: ["topics", "calibration", "tracks", "takeaways"], sharedTakeaways: ["t1:1.1"] }));
		for (const k of ["topics", "moreTopics", "calibration", "tracks", "takeaways"]) assert.ok(!(k in p), k);
	});
	it("omits takeaways, moreTopics and calibration when empty (keys absent)", () => {
		const view = { ...sampleView(), calibration: null };
		const p = publicProfile(view, on());
		assert.ok(!("takeaways" in p) && !("moreTopics" in p) && !("calibration" in p));
	});
	it("shows at most 12 topics and counts the rest; at most 10 takeaways", () => {
		const view = sampleView(20);
		view.takeaways = Array.from({ length: 14 }, (_, i) => ({ id: `t1:s${i}`, text: `T${i}`, section: "S", on: null }));
		const p = publicProfile(view, on({ sharedTakeaways: view.takeaways.map((t) => t.id) }));
		assert.equal(p.topics!.length, 12);
		assert.equal(p.moreTopics, 21 - 12);
		assert.equal(p.takeaways!.length, 10);
	});
	it("the sample is stable JSON with a known shape", () => {
		const p = publicProfile(sampleView(), on({ bio: "Learning." }));
		assert.equal(p.name, "Ujjwal");
		assert.equal(p.bio, "Learning.");
		assert.equal(p.since, "2026-01");
		assert.equal(p.hoursPerWeek, 4.5);
		assert.equal(p.builtOn, "2026-11-10");
	});
});

const jud = (n: number, verdict: "got" | "lost") =>
	Array.from({ length: n }, () => ({ sure: 3 as const, verdict }));

describe("public calibration and bounds", () => {
	it("calibration ignores hidden tracks and needs 10 judged answers among visible ones", () => {
		const view = sampleView();
		const few = [{ trackId: "t1", results: jud(4, "got") }, { trackId: "t2", results: jud(20, "lost") }];
		assert.ok(!("calibration" in publicProfile(view, on({ hiddenTracks: ["t2"] }), few)));
		const both = [{ trackId: "t1", results: jud(10, "got") }, { trackId: "t2", results: jud(20, "lost") }];
		const shown = publicProfile(view, on({ hiddenTracks: ["t2"] }), both).calibration!;
		const alone = publicProfile(view, on(), [both[0]!]).calibration!;
		assert.equal(shown, alone);
		assert.notEqual(publicProfile(view, on(), both).calibration, shown);
	});
	it("map topics carry the track's name only when the map is on, and not for hidden tracks", () => {
		const p = publicProfile(sampleView(), on({ hiddenTracks: ["t2"] }));
		assert.ok(p.topics!.every((t) => t.trackName === "Python"));
		const off = publicProfile(sampleView(), on({ hide: ["map"] }));
		assert.ok(off.topics!.every((t) => !("trackName" in t)));
		assert.ok(!JSON.stringify(p).includes("Hidden track"));
	});
	it("bounds tracks and long strings", () => {
		const long = "é".repeat(300);
		const view = sampleView();
		view.tracks = Array.from({ length: 60 }, (_, i) => ({ id: `x${i}`, title: long, done: 0, total: 1, line: long, lastActiveOn: null }));
		view.topics = [{ ...topic(0), name: long }];
		view.takeaways = [{ id: "x0:1", text: "t", section: long, on: null }];
		const p = publicProfile(view, on({ sharedTakeaways: ["x0:1"] }));
		assert.equal(p.tracks!.length, 50);
		for (const s of [p.tracks![0]!.title, p.tracks![0]!.line, p.topics![0]!.name, p.takeaways![0]!.section]) assert.equal(Array.from(s).length, 200);
	});
});

describe("the answers behind calibration stay on the server", () => {
	it("calibrationInputs keeps only sure and verdict, never notes", async () => {
		const { calibrationInputs } = await import("../src/core/profile.ts");
		const sec = { reviewResults: [{ sure: 3, verdict: "got", note: "SECRET NOTE", early: true }, null] };
		const c = { id: "t1", available: true, archived: false, chapters: [{ sections: [sec] }] };
		const out = calibrationInputs([c] as never);
		assert.deepEqual(out, [{ trackId: "t1", results: [{ sure: 3, verdict: "got" }] }]);
		assert.ok(!JSON.stringify(out).includes("SECRET"));
	});
	it("the page's profileView (what GET /api/profile returns) has no answers", () => {
		const r = server.profileView(new Date(2026, 10, 10, 12, 0));
		assert.deepEqual(Object.keys(r).sort(), ["hosted", "learnerName", "settings", "view"]);
		const text = JSON.stringify(r);
		assert.ok(!text.includes("trackResults") && !text.includes("calibrationOf"));
	});
});

describe("the public file", () => {
	const file = (root: string) => path.join(root, "profile", "public.json");
	it("writes and removes the file atomically", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		store.writePublicProfile(publicProfile(sampleView(), on()), root);
		assert.equal(JSON.parse(fs.readFileSync(file(root), "utf-8")).name, "Ujjwal");
		assert.deepEqual(fs.readdirSync(path.join(root, "profile")), ["public.json"]);
		store.removePublicProfile(root);
		assert.ok(!fs.existsSync(file(root)));
		store.removePublicProfile(root); // missing is fine
	});
	it("republish writes while on and hosted, and removes when off, nameless or not hosted", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		const view = sampleView();
		const run = (settings: ReturnType<typeof on>, hosted: boolean) => server.republishProfile(new Date("2026-11-10T10:00:00Z"), { root, hosted, build: () => ({ view, settings }) });
		run(on(), true);
		assert.ok(fs.existsSync(file(root)));
		run(on({ public: false }), true);
		assert.ok(!fs.existsSync(file(root)));
		run(on(), true);
		run(on(), false);
		assert.ok(!fs.existsSync(file(root)));
		run(on(), true);
		run(on({ name: "" }), true);
		assert.ok(!fs.existsSync(file(root)));
	});
	it("a failing republish never throws", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		const orig = console.error;
		const logged: string[] = [];
		console.error = (...a: unknown[]) => { logged.push(a.join(" ")); };
		try {
			assert.doesNotThrow(() => server.republishProfile(new Date(), { root, hosted: true, build: () => { throw new Error("boom"); } }));
		} finally {
			console.error = orig;
		}
		assert.ok(logged.some((l) => l.includes("[renfy]") && l.includes("boom")));
	});
	it("a failed republish removes the old file instead of leaving it", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		store.writePublicProfile(publicProfile(sampleView(), on()), root);
		const orig = console.error;
		console.error = () => {};
		try {
			assert.doesNotThrow(() => server.republishProfile(new Date(), { root, hosted: true, build: () => { throw new Error("boom"); } }));
		} finally {
			console.error = orig;
		}
		assert.ok(!fs.existsSync(file(root)));
	});
	it("hiding a track or un-sharing a takeaway rewrites the file at once", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		const ctx = { hosted: true, trackIds: ["t1", "t2"], takeawayIds: ["t1:1.1", "t2:1.1"], root, view: sampleView() };
		const read = () => JSON.parse(fs.readFileSync(file(root), "utf-8")) as { takeaways?: { text: string }[]; tracks?: { title: string }[] };
		server.saveProfileSettings({ public: true, name: "Ann", sharedTakeaways: ["t1:1.1", "t2:1.1"] }, ctx);
		assert.ok(read().tracks!.some((t) => t.title === "Hidden track"));
		assert.equal(read().takeaways!.length, 2);
		server.saveProfileSettings({ hiddenTracks: ["t2"] }, ctx);
		assert.ok(!read().tracks!.some((t) => t.title === "Hidden track"));
		assert.deepEqual(read().takeaways!.map((t) => t.text), ["Broadcasting stretches the smaller tensor."]);
		server.saveProfileSettings({ sharedTakeaways: [] }, ctx);
		assert.ok(!("takeaways" in read()));
	});
	it("saving settings republishes", () => {
		const root = fs.mkdtempSync(path.join(tmp, "root-"));
		const res = server.saveProfileSettings({ public: true, name: "Ann" }, { hosted: true, trackIds: [], takeawayIds: [], root });
		assert.ok(res.ok);
		// The live view is built from the (empty) test data root; the file is written under the save root.
		assert.ok(fs.existsSync(file(root)));
		server.saveProfileSettings({ public: false }, { hosted: true, trackIds: [], takeawayIds: [], root });
		assert.ok(!fs.existsSync(file(root)));
	});
});
