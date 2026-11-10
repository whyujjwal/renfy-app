/** The profile settings (Renfy): lenient parsing and the file round trip on a temp root. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-profile-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const core = await import("../src/core/profile.ts");
const store = await import("../src/store/profile.ts");
const server = await import("../src/server/profile.ts");

describe("parseProfileSettings", () => {
	it("cuts a 200 character bio to 140 and a long name to 60", () => {
		const s = core.parseProfileSettings({ name: "n".repeat(90), bio: "b".repeat(200) });
		assert.equal(s.bio.length, 140);
		assert.equal(s.name.length, 60);
	});
	it("trims text and keeps only known blocks and strings", () => {
		const s = core.parseProfileSettings({ name: "  Maya ", hide: ["map", "nope", 3], hiddenTracks: ["a", "a", 4], sharedTakeaways: ["a:1.1"], public: true });
		assert.equal(s.name, "Maya");
		assert.deepEqual(s.hide, ["map"]);
		assert.deepEqual(s.hiddenTracks, ["a"]);
		assert.deepEqual(s.sharedTakeaways, ["a:1.1"]);
		assert.equal(s.public, true);
	});
	it("turns junk into the empty settings", () => {
		for (const junk of [null, undefined, "x", 5, [], { public: "yes" }]) assert.deepEqual(core.parseProfileSettings(junk), core.EMPTY_PROFILE_SETTINGS);
	});
});

describe("profile settings file", () => {
	it("reads empty when missing or damaged, and round-trips a write", () => {
		const root = path.join(tmp, "root");
		assert.deepEqual(store.readProfileSettings(root), core.EMPTY_PROFILE_SETTINGS);
		fs.mkdirSync(store.profileDir(root), { recursive: true });
		fs.writeFileSync(path.join(store.profileDir(root), "settings.json"), "{not json");
		assert.deepEqual(store.readProfileSettings(root), core.EMPTY_PROFILE_SETTINGS);
		const s = { ...core.EMPTY_PROFILE_SETTINGS, name: "Maya", bio: "Learning maths", hide: ["calendar" as const] };
		store.writeProfileSettings(s, root);
		assert.deepEqual(store.readProfileSettings(root), s);
		assert.ok(fs.existsSync(path.join(root, "profile", "settings.json")));
	});
});

describe("profileView", () => {
	it("is empty for a learner with nothing yet, and not hosted", () => {
		const r = server.profileView(new Date(2026, 10, 10, 12, 0));
		assert.deepEqual(r.view.topics, []);
		assert.equal(r.hosted, false);
		assert.deepEqual(r.settings, core.EMPTY_PROFILE_SETTINGS);
		assert.equal(r.view.builtOn, "2026-11-10");
	});
	it("finds the earliest day among sections, chats and the log", () => {
		const day = server.earliestDay(
			[{ chapters: [{ sections: [{ doneAt: new Date(2026, 9, 5, 10).toISOString() }] }] }] as never,
			[new Date(2026, 10, 1, 10).toISOString()],
			["2026-10-20"],
		);
		assert.equal(day, "2026-10-05");
		assert.equal(server.earliestDay([], [], []), null);
	});
});
