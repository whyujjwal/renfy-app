import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY, libraryEntries, libraryTrack } from "../src/index.ts";

test("the library has 11 tracks and 567 sections", () => {
	assert.equal(LIBRARY.length, 11);
	assert.equal(LIBRARY.reduce((n, t) => n + t.sections.length, 0), 567);
});

test("track ids are unique and section ids are unique within a track", () => {
	assert.equal(new Set(LIBRARY.map((t) => t.id)).size, LIBRARY.length);
	for (const t of LIBRARY) assert.equal(new Set(t.sections.map((s) => s.id)).size, t.sections.length, t.id);
});

test("libraryTrack finds a track by id", () => {
	assert.equal(libraryTrack("python")?.code, "PY");
	assert.equal(libraryTrack("nope"), undefined);
});

test("libraryEntries describes every track", () => {
	const entries = libraryEntries();
	assert.equal(entries.length, 11);
	for (const e of entries) assert.ok(e.sections > 0 && e.hours >= 1);
});
