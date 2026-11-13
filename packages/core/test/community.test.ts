/**
 * Community tracks: who may share a track, what a share keeps (and never keeps), what each state says to the
 * learner, and how a share is read back. Pure decisions; the API and the screens only apply them.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCourseDefinition, type CourseDefinition } from "../src/course.ts";
import {
	DESCRIPTION_MAX,
	DESCRIPTION_MIN,
	REPORT_MAX,
	REPORT_MIN,
	SHARE_MIN_SECTIONS,
	authorLine,
	buildSnapshot,
	canShareTrack,
	checkDescription,
	checkReason,
	parseSnapshot,
	shareState,
	snapshotFacts,
	type OwnShare,
} from "../src/community.ts";

const section = (n: number, extra: Record<string, unknown> = {}) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "One", title: `Part ${n}`, isIntro: false, url: `https://example.org/${n}`, words: 400, minutes: 12, materialId: "m", ...extra });
const def = (extra: Record<string, unknown> = {}, count = 6): CourseDefinition =>
	parseCourseDefinition({
		id: "designed-ab12",
		code: "MINE",
		title: "My plan",
		url: "https://example.org/",
		summary: "Old summary",
		goal: "Get a job at Acme next spring",
		background: "I am a nurse",
		hoursPerWeek: 7,
		origin: "designed",
		createdAt: "2026-01-01T00:00:00Z",
		materials: [{ id: "m", title: "The book", author: "A. Writer", url: "https://example.org/book", kind: "book", free: true, why: "Clear." }],
		sections: Array.from({ length: count }, (_, i) => section(i + 1, i === 0 ? { file: "/Users/me/secret.md" } : {})),
		...extra,
	});
const GOOD = "A plan for nurses who want to learn data skills: statistics first, then a little code, all from free books.";

describe("who may share a track", () => {
	const t = (o: Partial<Parameters<typeof canShareTrack>[0]> = {}) => ({ origin: "designed" as const, archived: false, sections: 6, fromCommunity: false, ...o });
	it("allows a planned or imported track with enough sections", () => {
		assert.deepEqual(canShareTrack(t()), { ok: true });
		assert.deepEqual(canShareTrack(t({ origin: "imported" })), { ok: true });
		assert.deepEqual(canShareTrack(t({ sections: SHARE_MIN_SECTIONS })), { ok: true });
	});
	it("says plainly why not", () => {
		const no = (o: Partial<Parameters<typeof canShareTrack>[0]>) => {
			const r = canShareTrack(t(o));
			assert.equal(r.ok, false);
			return r.ok ? "" : r.reason;
		};
		assert.match(no({ origin: "library" }), /curated/);
		assert.match(no({ origin: "book" }), /planned or imported/);
		assert.match(no({ fromCommunity: true }), /community/);
		assert.match(no({ archived: true }), /archived/);
		assert.match(no({ sections: SHARE_MIN_SECTIONS - 1 }), new RegExp(`at least ${SHARE_MIN_SECTIONS} sections`));
	});
});

describe("a snapshot", () => {
	it("keeps the title, the description as the summary, the materials and the sections", () => {
		const s = buildSnapshot(def(), GOOD);
		assert.equal(s.title, "My plan");
		assert.equal(s.summary, GOOD);
		assert.equal(s.materials.length, 1);
		assert.equal(s.sections.length, 6);
		assert.equal(s.origin, "designed");
	});
	it("never keeps anything personal", () => {
		const s = buildSnapshot(def(), GOOD) as unknown as Record<string, unknown>;
		for (const k of ["goal", "background", "hoursPerWeek", "createdAt", "archived", "level", "area", "listing", "prerequisites"]) assert.equal(k in s, false, k);
		assert.equal(JSON.stringify(s).includes("secret.md"), false);
		assert.equal(JSON.stringify(s).includes("Acme"), false);
		assert.equal(JSON.stringify(s).includes("nurse\""), false);
	});
	it("is a copy: changing the learner's track later changes nothing in it", () => {
		const d = def();
		const s = buildSnapshot(d, GOOD);
		d.sections[0]!.title = "Changed";
		d.materials[0]!.title = "Changed";
		assert.equal(s.sections[0]!.title, "Part 1");
		assert.equal(s.materials[0]!.title, "The book");
	});
	it("reads back as a track, and is refused when it is not one or has a link that is not a web link", () => {
		const s = buildSnapshot(def(), GOOD);
		assert.equal(parseSnapshot(JSON.parse(JSON.stringify(s)))?.title, "My plan");
		assert.equal(parseSnapshot({ nope: 1 }), null);
		const bad = JSON.parse(JSON.stringify(s));
		bad.sections[1].url = "javascript:alert(1)";
		assert.equal(parseSnapshot(bad), null);
		const tooFew = JSON.parse(JSON.stringify(s));
		tooFew.sections = tooFew.sections.slice(0, 2);
		assert.equal(parseSnapshot(tooFew)?.sections.length, 2, "reading is not judging: the share rules are checked when sharing");
	});
	it("says how many sections and about how many hours", () => {
		assert.deepEqual(snapshotFacts(buildSnapshot(def(), GOOD)), { sections: 6, hours: 1, unit: "section", materials: ["The book"] });
		assert.equal(snapshotFacts(buildSnapshot(def({}, 40), GOOD)).hours, 8);
	});
});

describe("what a learner writes", () => {
	it("needs a description of 40 to 400 characters, trimmed", () => {
		assert.equal(DESCRIPTION_MIN, 40);
		assert.equal(DESCRIPTION_MAX, 400);
		assert.deepEqual(checkDescription(`  ${GOOD}  `), { ok: true, text: GOOD });
		const short = checkDescription("Too short");
		assert.equal(short.ok, false);
		assert.match(short.ok ? "" : short.error, /at least 40/);
		assert.equal(checkDescription("x".repeat(401)).ok, false);
		assert.equal(checkDescription(" ".repeat(60)).ok, false);
	});
	it("needs a reason of 10 to 500 characters for a report", () => {
		assert.equal(REPORT_MIN, 10);
		assert.equal(REPORT_MAX, 500);
		assert.equal(checkReason("Spam links").ok, true);
		assert.equal(checkReason("Too short").ok, false);
		assert.equal(checkReason("x".repeat(501)).ok, false);
	});
});

const own = (o: Partial<OwnShare> = {}): OwnShare => ({ id: "s1", trackId: "t1", title: "My plan", description: GOOD, sections: 6, hours: 1, version: 1, status: "pending", reason: null, sentAt: "2026-11-01T00:00:00Z", learners: 0, live: false, ...o });

describe("what each state says", () => {
	it("waiting for review", () => {
		const s = shareState(own());
		assert.equal(s.label, "Waiting for review");
		assert.equal(s.canWithdraw, true);
		assert.match(s.line, /answer will show here/);
	});
	it("shared with the community, with how many learners added it", () => {
		assert.equal(shareState(own({ status: "approved", live: true })).label, "Shared with the community");
		assert.equal(shareState(own({ status: "approved", live: true, learners: 0 })).line, "Nobody has added it yet.");
		assert.equal(shareState(own({ status: "approved", live: true, learners: 1 })).line, "1 learner added it.");
		assert.equal(shareState(own({ status: "approved", live: true, learners: 12 })).line, "12 learners added it.");
	});
	it("a new version waiting leaves the old one shared", () => {
		const s = shareState(own({ status: "pending", live: true, version: 2, learners: 3 }));
		assert.equal(s.label, "Shared with the community");
		assert.match(s.line, /3 learners added it\. A newer version is waiting for review\. The earlier one stays shared until then\./);
	});
	it("not approved shows the reason and never blames", () => {
		const s = shareState(own({ status: "rejected", reason: "Several links go to a login page." }));
		assert.equal(s.label, "Not approved");
		assert.match(s.line, /Several links go to a login page\./);
		assert.match(s.line, /change the track and share it again/i);
		assert.equal(s.canWithdraw, false);
		assert.match(shareState(own({ status: "rejected", reason: "No.", live: true })).line, /earlier version is still shared/);
	});
	it("taken down shows the reason and says copies stay", () => {
		const s = shareState(own({ status: "taken_down", reason: "It copies a paid course." }));
		assert.equal(s.label, "Taken down");
		assert.match(s.line, /It copies a paid course\./);
		assert.match(s.line, /keep their copy/);
		assert.equal(s.canWithdraw, false);
	});
	it("a withdrawn share has no state to show", () => {
		assert.equal(shareState(own({ status: "withdrawn" })).label, "Not shared");
	});
	it("uses plain words: no exclamation marks, arrows or all-caps", () => {
		for (const status of ["pending", "approved", "rejected", "taken_down", "withdrawn"] as const) {
			const s = shareState(own({ status, reason: "A reason.", live: status === "approved" }));
			assert.doesNotMatch(`${s.label} ${s.line}`, /[!→←]|->/);
		}
	});
});

describe("by whom", () => {
	it("names the author, or says a learner when there is no name", () => {
		assert.equal(authorLine("Maya"), "by Maya");
		assert.equal(authorLine("  "), "by a Renfy learner");
		assert.equal(authorLine(null), "by a Renfy learner");
	});
});
