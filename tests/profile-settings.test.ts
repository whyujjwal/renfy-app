/** Settings → Profile (Renfy): the hardening of parseProfileSettings and saveProfileSettings. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-profile-settings-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const core = await import("../src/core/profile.ts");
const server = await import("../src/server/profile.ts");
const store = await import("../src/store/profile.ts");

const ctx = (over: Partial<{ hosted: boolean; trackIds: string[]; takeawayIds: string[]; root: string }> = {}) => ({
	hosted: true,
	trackIds: ["python", "d2l"],
	takeawayIds: ["python:1.1", "d2l:2.5"],
	root: fs.mkdtempSync(path.join(tmp, "root-")),
	...over,
});

describe("parseProfileSettings hardening", () => {
	it("caps the two lists at 500 items", () => {
		const many = Array.from({ length: 800 }, (_, i) => `t${i}`);
		const s = core.parseProfileSettings({ hiddenTracks: many, sharedTakeaways: many });
		assert.equal(s.hiddenTracks.length, 500);
		assert.equal(s.sharedTakeaways.length, 500);
	});
	it("drops items longer than 200 characters", () => {
		const s = core.parseProfileSettings({ hiddenTracks: ["x".repeat(201), "ok"], sharedTakeaways: ["y".repeat(200), "z".repeat(250)] });
		assert.deepEqual(s.hiddenTracks, ["ok"]);
		assert.deepEqual(s.sharedTakeaways, ["y".repeat(200)]);
	});
	it("cuts name and bio by code points, never splitting an emoji", () => {
		const s = core.parseProfileSettings({ name: "😀".repeat(70), bio: "😀".repeat(150) });
		assert.equal(Array.from(s.name).length, 60);
		assert.equal(Array.from(s.bio).length, 140);
		assert.ok(!/[\uD800-\uDBFF]$/.test(s.name));
		assert.ok(!/[\uD800-\uDBFF]$/.test(s.bio));
	});
});

describe("saveProfileSettings", () => {
	it("refuses to go public with no display name", () => {
		const r = server.saveProfileSettings({ public: true, name: "  " }, ctx());
		assert.deepEqual(r, { ok: false, status: 400, error: "Add a display name first." });
	});
	it("refuses to go public when not hosted", () => {
		const r = server.saveProfileSettings({ public: true, name: "Maya" }, ctx({ hosted: false }));
		assert.deepEqual(r, { ok: false, status: 400, error: "Publishing your profile needs hosted Renfy." });
	});
	it("a stored public:true on a machine that is not hosted does not block unrelated saves, and is turned off", () => {
		const c = ctx({ hosted: false });
		store.writeProfileSettings({ ...core.EMPTY_PROFILE_SETTINGS, name: "Maya", public: true }, c.root);
		const r = server.saveProfileSettings({ bio: "hello" }, c);
		assert.equal(r.ok, true);
		if (!r.ok) return;
		assert.equal(r.settings.public, false);
		assert.equal(r.settings.bio, "hello");
		assert.equal(store.readProfileSettings(c.root).public, false);
	});
	it("a stored public:true whose name was cleared does not block saves, and is turned off with the public file removed", () => {
		const c = ctx();
		store.writeProfileSettings({ ...core.EMPTY_PROFILE_SETTINGS, name: "", public: true }, c.root);
		fs.mkdirSync(store.profileDir(c.root), { recursive: true });
		const pub = path.join(store.profileDir(c.root), "public.json");
		fs.writeFileSync(pub, "{}");
		const r = server.saveProfileSettings({ bio: "hi" }, c);
		assert.equal(r.ok, true);
		if (!r.ok) return;
		assert.equal(r.settings.public, false);
		assert.equal(fs.existsSync(pub), false);
	});
	it("still refuses when a save turns public on without a name or off hosted, even if public was stored on", () => {
		const c = ctx({ hosted: false });
		const r = server.saveProfileSettings({ public: true, name: "Maya" }, c);
		assert.equal(r.ok, false);
	});
	it("trims and saves, and the file holds it", () => {
		const c = ctx();
		const r = server.saveProfileSettings({ name: "  Maya ", bio: " learning ", public: true, hide: ["map", "nope"] }, c);
		assert.equal(r.ok, true);
		if (!r.ok) return;
		assert.equal(r.settings.name, "Maya");
		assert.equal(r.settings.bio, "learning");
		assert.equal(r.settings.public, true);
		assert.deepEqual(r.settings.hide, ["map"]);
		assert.deepEqual(store.readProfileSettings(c.root), r.settings);
	});
	it("drops unknown track ids and takeaway ids", () => {
		const r = server.saveProfileSettings({ hiddenTracks: ["python", "ghost"], sharedTakeaways: ["d2l:2.5", "d2l:9.9", "log:abc"] }, ctx());
		assert.equal(r.ok, true);
		if (!r.ok) return;
		assert.deepEqual(r.settings.hiddenTracks, ["python"]);
		assert.deepEqual(r.settings.sharedTakeaways, ["d2l:2.5"]);
	});
	it("keeps stored fields the body leaves out", () => {
		const c = ctx();
		server.saveProfileSettings({ name: "Maya", sharedTakeaways: ["python:1.1"] }, c);
		const r = server.saveProfileSettings({ bio: "hi" }, c);
		assert.equal(r.ok, true);
		if (!r.ok) return;
		assert.equal(r.settings.name, "Maya");
		assert.deepEqual(r.settings.sharedTakeaways, ["python:1.1"]);
	});
	it("refuses a body that is not an object", () => {
		for (const junk of [null, "x", 5, []]) {
			const r = server.saveProfileSettings(junk, ctx());
			assert.equal(r.ok, false);
		}
	});
	it("switching off needs no name and works anywhere", () => {
		const r = server.saveProfileSettings({ public: false }, ctx({ hosted: false }));
		assert.equal(r.ok, true);
	});
});
