import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY, libraryEntries, libraryTrack } from "../src/index.ts";
import { catalogueProblems } from "../scripts/check-track.ts";

test("every curated track meets the catalogue's rules", () => {
	assert.ok(LIBRARY.length > 0);
	for (const t of LIBRARY) assert.deepEqual(catalogueProblems(t), [], t.id);
});

test("track ids, codes and public page addresses are unique", () => {
	assert.equal(new Set(LIBRARY.map((t) => t.id)).size, LIBRARY.length, "ids");
	assert.equal(new Set(LIBRARY.map((t) => t.code)).size, LIBRARY.length, "codes");
	assert.equal(new Set(LIBRARY.map((t) => t.listing?.slug)).size, LIBRARY.length, "listing slugs");
});

test("section ids are unique within a track", () => {
	for (const t of LIBRARY) assert.equal(new Set(t.sections.map((s) => s.id)).size, t.sections.length, t.id);
});

test("libraryTrack finds a track by id", () => {
	const first = LIBRARY[0]!;
	assert.equal(libraryTrack(first.id)?.code, first.code);
	assert.equal(libraryTrack("nope"), undefined);
});

test("libraryEntries describes every track with sections, hours, level and shelf", () => {
	const entries = libraryEntries();
	assert.equal(entries.length, LIBRARY.length);
	for (const e of entries) assert.ok(e.sections > 0 && e.hours >= 1 && e.level && e.area, e.id);
});
