/**
 * What a curated track says about itself in the catalogue: how hard it is, which shelf it sits on,
 * what a learner should know first, and its public page. A learner's own track has none of these.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCourseDefinition, TRACK_AREAS, TRACK_AREA_LABEL, TRACK_LEVELS, TRACK_LEVEL_LABEL } from "../src/course.ts";
import { libraryEntryOf } from "../src/course-library.ts";

const base = {
	id: "ostep",
	code: "OS",
	title: "Operating systems with OSTEP",
	url: "https://example.org/ostep/",
	summary: "For people who can program and want to know what the machine does underneath.",
	origin: "library",
	materials: [{ id: "book", title: "Operating Systems: Three Easy Pieces", url: "https://example.org/ostep/", kind: "book", free: true, why: "A clear, free book." }],
	sections: [{ id: "1.1", chapter: 1, chapterTitle: "Virtualization", title: "Processes", isIntro: false, url: "https://example.org/ostep/cpu-intro.pdf", words: 4000, minutes: 25, materialId: "book" }],
};
const listing = { slug: "operating-systems", subject: "Operating systems", heading: "Study operating systems with OSTEP", owner: "Remzi and Andrea Arpaci-Dusseau" };

describe("a curated track's place in the catalogue", () => {
	it("keeps its level, its area, what to know first and its public listing", () => {
		const t = parseCourseDefinition({ ...base, level: "advanced", area: "systems", prerequisites: "  You can write programs in C or a similar language.  ", listing });
		assert.equal(t.level, "advanced");
		assert.equal(t.area, "systems");
		assert.equal(t.prerequisites, "You can write programs in C or a similar language.");
		assert.deepEqual(t.listing, listing);
	});

	it("leaves them out of a track that does not set them, such as a learner's own", () => {
		const t = parseCourseDefinition(base);
		assert.equal(t.level, undefined);
		assert.equal(t.area, undefined);
		assert.equal(t.prerequisites, undefined);
		assert.equal(t.listing, undefined);
	});

	it("refuses a level or area that is not on the list, and a listing with a bad address", () => {
		assert.throws(() => parseCourseDefinition({ ...base, level: "expert" }), /level/);
		assert.throws(() => parseCourseDefinition({ ...base, area: "cooking" }), /area/);
		assert.throws(() => parseCourseDefinition({ ...base, listing: { ...listing, slug: "Operating Systems!" } }), /slug/);
		assert.throws(() => parseCourseDefinition({ ...base, listing: { ...listing, heading: "" } }), /heading/);
		assert.throws(() => parseCourseDefinition({ ...base, listing: "operating-systems" }), /listing/);
	});

	it("names every level and area in plain words", () => {
		assert.deepEqual([...TRACK_LEVELS], ["foundations", "intermediate", "advanced"]);
		for (const l of TRACK_LEVELS) assert.ok(TRACK_LEVEL_LABEL[l].length > 0);
		assert.equal(TRACK_AREA_LABEL.systems, "Computer systems");
		assert.equal(TRACK_AREA_LABEL.theory, "CS theory and languages");
		for (const a of TRACK_AREAS) assert.ok(TRACK_AREA_LABEL[a].length > 0);
	});

	it("shows level, area and what to know first on the track's catalogue entry", () => {
		const entry = libraryEntryOf(parseCourseDefinition({ ...base, level: "advanced", area: "systems", prerequisites: "You can write programs in C.", listing }));
		assert.equal(entry.level, "advanced");
		assert.equal(entry.area, "systems");
		assert.equal(entry.prerequisites, "You can write programs in C.");
		const plain = libraryEntryOf(parseCourseDefinition(base));
		assert.equal(plain.level, undefined);
		assert.equal(plain.area, undefined);
	});
});
