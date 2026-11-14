import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PublicProfile } from "@renfy/core/profile";
import { ProfileHero } from "@/components/profile/hero";
import { cleanHandle, daysGrid, graphParts, handleProblem, isEmptyProfile as modelEmpty, relativeDay, scaledTicks, sinceWords, whenWords } from "@/components/profile/model";
import { navTone, PublicNav, PublicShell } from "@/components/profile/public-shell";
import { EMPTY_SAMPLE, SAMPLE_PROFILE, SPARSE_SAMPLE } from "@/components/profile/sample";
import { isEmptyProfile, NothingYet, ProfileSections } from "@/components/profile/sections";
import { Avatar } from "@/components/ui";
import ProfileSheet from "@/app/dev/profile/page";

const TODAY = SAMPLE_PROFILE.builtOn;

const page = (p: PublicProfile) =>
	renderToStaticMarkup(
		<PublicShell>
			<ProfileHero data={p} handle="maya" today={p.builtOn} nav={<PublicNav />} />
			{isEmptyProfile(p) ? <NothingYet /> : <ProfileSections data={p} today={p.builtOn} />}
		</PublicShell>,
	);

const HEADINGS = ["Days studied", "The shelf", "What I know", "In my own words", "Work", "The tutor&#x27;s note", "Lately"];
const h2s = (html: string): string[] => [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]!);

describe("the public profile page", () => {
	it("draws the sections in the mockup's order", () => {
		const names = h2s(page(SAMPLE_PROFILE));
		expect(names).toEqual(HEADINGS);
		expect(renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} />)).toContain("ideas in the graph");
	});

	it("ships no script and draws nothing for an empty file", () => {
		expect(page(SAMPLE_PROFILE)).not.toContain("<script");
		const empty = page(EMPTY_SAMPLE);
		expect(empty).not.toContain("<script");
		expect(isEmptyProfile(EMPTY_SAMPLE)).toBe(true);
		expect(modelEmpty(SAMPLE_PROFILE)).toBe(false);
		expect(renderToStaticMarkup(<ProfileSections data={EMPTY_SAMPLE} today={TODAY} />)).toBe("");
		for (const h of HEADINGS) expect(empty).not.toContain(h);
		expect(empty).toContain("Nothing to show yet.");
		// The hero is still there: a name, and the picture.
		expect(empty).toContain("Sam Rivera");
		expect(empty).toContain("<svg");
		// Nothing zero-filled and no empty graph.
		expect(empty).not.toContain("ideas in the graph");
		expect(empty).not.toContain("pf-graph");
	});

	it("leaves out a section when its key is gone", () => {
		const keys: [keyof PublicProfile, string][] = [
			["days", "Days studied"],
			["shelf", "The shelf"],
			["takeaways", "In my own words"],
			["lately", "Lately"],
		];
		for (const [key, heading] of keys) {
			const { [key]: _gone, ...rest } = SAMPLE_PROFILE;
			void _gone;
			expect(h2s(page(rest as PublicProfile))).not.toContain(heading);
		}
		const { graph: _g, areas: _a, topics: _t, argument: _arg, ...noKnow } = SAMPLE_PROFILE;
		void [_g, _a, _t, _arg];
		expect(h2s(page(noKnow as PublicProfile))).not.toContain("What I know");
		const { problems: _p, papers: _pp, authored: _au, ...noWork } = SAMPLE_PROFILE;
		void [_p, _pp, _au];
		expect(h2s(page(noWork as PublicProfile))).not.toContain("Work");
		const { numbers: _n, ...noNumbers } = SAMPLE_PROFILE;
		void _n;
		expect(page(noNumbers as PublicProfile)).not.toContain("tracks finished");
	});

	it("draws a sparse learner without a graph or a zero-filled gap", () => {
		const html = page(SPARSE_SAMPLE);
		expect(h2s(html)).toEqual(["Days studied", "The shelf", "Lately"]);
		expect(html).not.toContain("pf-graph");
		expect(html).toContain("Noor Haddad");
		// A figure that is still nothing is not shown: "0 papers read" says nothing good.
		expect(html).toContain("sessions with the tutor");
		for (const zero of ["ideas in the graph", "problems solved", "papers read", "tracks finished"]) expect(html).not.toContain(zero);
	});

	it("leaves the number row out when every figure is nothing", () => {
		const html = page({ ...SPARSE_SAMPLE, numbers: { ideas: 0, sessions: 0, hours: 0, problems: 0, papers: 0, finished: 0 } });
		expect(html).not.toContain('aria-label="The numbers"');
	});

	it("escapes text instead of treating it as markup", () => {
		const evil: PublicProfile = {
			...SAMPLE_PROFILE,
			name: "<script>alert(1)</script>",
			bio: "<img src=x onerror=alert(2)>",
			shelf: [{ ...SAMPLE_PROFILE.shelf![0]!, title: "<script>alert(3)</script>" }],
			takeaways: [{ text: "<script>alert(4)</script>", section: "<b>x</b>", track: "t", on: null }],
		};
		const html = page(evil);
		expect(html).not.toContain("<script");
		expect(html).not.toContain("<img src=x");
		expect(html).toContain("&lt;script&gt;alert(3)&lt;/script&gt;");
		expect(html).toContain("&lt;script&gt;alert(4)&lt;/script&gt;");
	});

	it("never says the words the product dropped", () => {
		for (const p of [SAMPLE_PROFILE, SPARSE_SAMPLE, EMPTY_SAMPLE]) {
			const text = page(p).replace(/<[^>]*>/g, " ");
			expect(text).not.toMatch(/streak|in a row|showed up|weekly goal/i);
			expect(text).not.toContain("—");
		}
	});

	it("draws every idea as a dot and every line with finite coordinates", () => {
		const html = renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} />);
		const g = SAMPLE_PROFILE.graph!;
		expect((html.match(/<circle /g) ?? []).length).toBeGreaterThanOrEqual(g.nodes.length);
		const lines = [...html.matchAll(/<line [^>]*>/g)].map((m) => m[0]);
		expect(lines.length).toBeGreaterThan(0);
		for (const l of lines) {
			for (const a of ["x1", "y1", "x2", "y2"]) {
				const v = Number(new RegExp(`${a}="([^"]*)"`).exec(l)?.[1]);
				expect(Number.isFinite(v), l).toBe(true);
			}
		}
		// Every dot is named, and the newest one is pink.
		expect(html).toContain("<title>Test-and-set</title>");
		expect(html).toContain("fill-now");
	});

	it("survives a graph with nothing valid in it", () => {
		const bad: PublicProfile = {
			...SAMPLE_PROFILE,
			graph: {
				w: 1000,
				h: 640,
				nodes: [
					{ x: Number.NaN, y: 4, d: 1, n: "nan", c: 0 },
					{ x: 10, y: 20, d: 9, n: "ok", c: 0 },
				],
				edges: [[0, 1], [1, 7], [1, 1]],
				labels: [{ text: "x".repeat(300), x: 5000, y: Number.NaN }],
				ideas: 2,
				arguments: 0,
				newest: 9,
			},
		};
		const html = renderToStaticMarkup(<ProfileSections data={bad} today={TODAY} />);
		expect(html).not.toContain("NaN");
		expect(html).not.toContain("<line ");
	});

	it("links a book with a public page and only that book", () => {
		const html = renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} />);
		expect(html).toContain('href="/learn/ostep"');
		const noSlug: PublicProfile = { ...SAMPLE_PROFILE, shelf: SAMPLE_PROFILE.shelf!.map((b) => ({ ...b, slug: undefined })) };
		expect(renderToStaticMarkup(<ProfileSections data={noSlug} today={TODAY} />)).not.toContain('href="/learn/');
	});

	it("keeps the page's links to https addresses", () => {
		const html = renderToStaticMarkup(<ProfileHero data={{ ...SAMPLE_PROFILE, links: ["https://github.com/mayaok", "javascript:alert(1)"] }} handle="maya" today={TODAY} />);
		expect(html).toContain('href="https://github.com/mayaok"');
		expect(html).toContain(">github.com/mayaok<");
		expect(html).not.toContain("javascript:");
	});

	it("sets the shelf in the two groups, and the numbers in words", () => {
		const html = renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} />);
		expect(html).toContain("On the desk");
		expect(html).toContain("Finished 9 November");
		expect(html).toContain("31 of 51");
		expect(html).toContain("hours this year");
		expect(html).toContain("34 learners added it");
	});
});

describe("the hero", () => {
	it("opens on the name, handle, since line and the learning-now card", () => {
		const html = renderToStaticMarkup(<ProfileHero data={SAMPLE_PROFILE} handle="maya" today={TODAY} />);
		expect(html).toContain("<h1");
		expect(html).toContain("Maya Okafor");
		expect(html).toContain("@maya · learning on Renfy since January 2026");
		expect(html).toContain("Learning now");
		expect(html).toContain("Chapter 28: Locks");
		expect(html).toContain("studied today");
		expect(html).toContain("Also on: Deep learning, paper by paper");
		expect(renderToStaticMarkup(<ProfileHero data={EMPTY_SAMPLE} handle="sam" today={TODAY} />)).not.toContain("Learning now");
	});

	it("draws a plain disc when there is no picture yet, and art when there is", () => {
		expect(renderToStaticMarkup(<Avatar avatar="" size={40} />)).not.toContain("<svg");
		expect(renderToStaticMarkup(<Avatar avatar="abc123xyz0" size={40} />)).toContain("<svg");
		expect(renderToStaticMarkup(<Avatar avatar="abc123xyz0" size={40} />)).toBe(renderToStaticMarkup(<Avatar avatar="abc123xyz0" size={40} />));
	});
});

describe("the header background", () => {
	const hero = (backdrop?: "paper" | "sky" | "glass") => renderToStaticMarkup(<ProfileHero data={{ ...SAMPLE_PROFILE, ...(backdrop ? { backdrop } : {}) }} handle="maya" today={TODAY} />);
	it("is nothing at all unless the learner chose one", () => {
		expect(hero()).not.toContain("rf-glass");
		expect(hero()).not.toContain("pf-graph");
	});
	it("follows the learner's choice", () => {
		expect(hero("paper")).toContain("--pf-graph");
		expect(hero("paper")).not.toContain("rf-glass");
		// Flat blue: the blue field with white type, but no ribs.
		expect(hero("sky")).toContain("rf-glass");
		expect(hero("sky")).not.toContain("rf-rib");
		expect(hero("glass")).toContain('data-field="hero"');
		expect(hero("glass")).toContain("rf-rib");
	});
	it("gives the nav white type on the dark ones and ink on the light ones", () => {
		const nav = (backdrop?: "paper" | "sky" | "glass") => renderToStaticMarkup(<PublicNav tone={navTone({ ...SAMPLE_PROFILE, ...(backdrop ? { backdrop } : {}) })} />);
		expect(nav()).toBe(nav("paper"));
		expect(nav("sky")).toBe(nav("glass"));
		expect(nav()).not.toBe(nav("glass"));
	});
});

describe("a small graph", () => {
	it("names more of its ideas and draws them larger, since there is room", () => {
		const nodes = Array.from({ length: 12 }, (_, i) => ({ x: 80 + (i % 4) * 260, y: 100 + Math.floor(i / 4) * 200, d: 1, n: `Idea ${i}`, c: 0 }));
		const edges: [number, number][] = [[0, 1], [1, 2], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11], [1, 5]];
		const small = graphParts({ w: 1000, h: 640, nodes, edges, labels: [], ideas: 12, arguments: 4, newest: 11 });
		expect(small.dots.filter((d) => d.top).length).toBeGreaterThan(3);
		// The same shape repeated into a big graph names only one idea per group.
		const many = Array.from({ length: 300 }, (_, i) => ({ ...nodes[i % 12]!, n: `Idea ${i}` }));
		const big = graphParts({ w: 1000, h: 640, nodes: many, edges, labels: [], ideas: 300, arguments: 4, newest: 299 });
		expect(big.dots.filter((d) => d.top).length).toBe(1);
		expect(small.dots[0]!.r).toBeGreaterThan(big.dots[0]!.r);
	});
});

describe("days studied", () => {
	it("ends on the learner's day and never draws a day after it", () => {
		const grid = daysGrid([{ day: "2026-11-14", level: 3 }, { day: "2026-11-10", level: 1 }], "2026-11-14");
		// 14 November 2026 is a Saturday: the last column is Monday to Saturday, then one empty place.
		const last = grid.weeks.at(-1)!.cells;
		expect(last.map((c) => c.day)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", null]);
		expect(last.filter((c) => c.today).map((c) => c.day)).toEqual(["2026-11-14"]);
		expect(last[1]!.level).toBe(1);
		expect(grid.studied).toBe(2);
		const days = grid.weeks.flatMap((w) => w.cells.map((c) => c.day).filter((d): d is string => d !== null));
		expect(days.every((d) => d <= "2026-11-14")).toBe(true);
		// A learner whose day is still Sunday elsewhere: the grid ends on Sunday, a full week.
		const sunday = daysGrid([], "2026-11-15");
		expect(sunday.weeks.at(-1)!.cells.map((c) => c.day).at(-1)).toBe("2026-11-15");
		expect(sunday.weeks.at(-1)!.cells.some((c) => c.day === null)).toBe(false);
	});

	it("grows with the learner: sixteen weeks for someone new, a year for someone a year in", () => {
		// A new learner does not get a year of empty squares.
		const fresh = daysGrid([{ day: "2026-11-14", level: 2 }], "2026-11-14");
		expect(fresh.weeks).toHaveLength(16);
		expect(fresh.span).toBe("in the last 16 weeks");
		// Twenty weeks in: their first week, every week since, and one spare column before it.
		const some = daysGrid([{ day: "2026-06-27", level: 1 }, { day: "2026-11-14", level: 2 }], "2026-11-14");
		expect(some.weeks).toHaveLength(22);
		expect(some.weeks[1]!.cells.some((c) => c.day === "2026-06-27")).toBe(true);
		expect(some.span).toBe("in the last 22 weeks");
		// A year in: the whole year, and it says so.
		const old = daysGrid([{ day: "2025-11-20", level: 1 }, { day: "2026-11-14", level: 2 }], "2026-11-14");
		expect(old.weeks).toHaveLength(53);
		expect(old.span).toBe("in the last year");
		// Nothing studied at all still lays out without a crash.
		expect(daysGrid(undefined, "2026-11-14").weeks).toHaveLength(16);
	});

	it("never sets two month names on top of each other", () => {
		// Sixteen weeks back from 14 November starts in the last days of July: "Jul" and "Aug" would collide.
		const grid = daysGrid([{ day: "2026-11-14", level: 2 }], "2026-11-14");
		const at = grid.months.wide.map((m) => m.at);
		const step = 100 / grid.weeks.length;
		for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(3 * step - 0.001);
		expect(grid.months.wide.map((m) => m.text)).toEqual(["Aug", "Sep", "Oct"]);
	});

	it("draws a new learner's few days as a short grid, in words that match", () => {
		const html = renderToStaticMarkup(<ProfileSections data={SPARSE_SAMPLE} today={SPARSE_SAMPLE.builtOn} />);
		expect(html).toContain("in the last 16 weeks");
		expect(html).not.toContain("in the last year");
	});

	it("draws one pink-outlined today and no streak words", () => {
		const html = renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} />);
		expect((html.match(/inset_0_0_0_1\.5px_var\(--rf-now\)/g) ?? []).length).toBe(1);
		expect(html).toContain("Studied on");
		expect(html).toContain("about 4 hours a week");
	});
});

describe("profile model", () => {
	it("words the date lines plainly", () => {
		expect(sinceWords("2026-03")).toBe("learning on Renfy since March 2026");
		expect(sinceWords(null)).toBe("");
		expect(relativeDay("2026-11-12", "2026-11-12")).toBe("today");
		expect(relativeDay("2026-11-11", "2026-11-12")).toBe("yesterday");
		expect(relativeDay("2026-11-05", "2026-11-12")).toBe("7 days ago");
		expect(relativeDay("2026-10-01", "2026-11-12")).toBe("6 weeks ago");
		expect(whenWords("2026-10-09", "2026-11-14")).toBe("9 October");
		expect(whenWords("2025-10-09", "2026-11-14")).toBe("9 October 2025");
	});

	it("scales a long track onto a short row of ticks without a lie at either end", () => {
		expect(scaledTicks(31, 51, 14)).toEqual({ total: 14, done: 9 });
		expect(scaledTicks(1, 500, 14).done).toBe(1);
		expect(scaledTicks(499, 500, 14).done).toBe(13);
		expect(scaledTicks(0, 500, 14).done).toBe(0);
		expect(scaledTicks(500, 500, 14).done).toBe(14);
		expect(scaledTicks(2, 5, 14)).toEqual({ total: 5, done: 2 });
	});

	it("checks the address", () => {
		expect(cleanHandle("  @Asha-K ")).toBe("asha-k");
		expect(handleProblem("")).toBeNull();
		expect(handleProblem("asha-k")).toBeNull();
		expect(handleProblem("a")).not.toBeNull();
		expect(handleProblem("-bad-")).not.toBeNull();
		expect(handleProblem("has space")).not.toBeNull();
	});
});

describe("/dev/profile", () => {
	it("draws the full sample, the sparse one and the empty one", () => {
		const html = renderToStaticMarkup(<ProfileSheet />);
		expect(html).toContain("Maya Okafor");
		expect(html).toContain("Noor Haddad");
		expect(html).toContain("Sam Rivera");
		expect(html).toContain("Nothing to show yet.");
		expect(html).not.toContain("<script");
	});
});
