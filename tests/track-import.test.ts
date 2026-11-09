/**
 * The list importer (Renfy practice tracks): every line shape, headings as
 * units, done checkboxes, difficulty words, titles from bare links, the
 * limits, and the course it builds.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCourseDefinition } from "../src/core/course.ts";
import { importToCourse, parseTrackList, trackNameFrom } from "../src/core/track-import.ts";

const items = (text: string) => parseTrackList(text).units.flatMap((u) => u.items);
const one = (text: string) => {
	const all = items(text);
	assert.equal(all.length, 1, `expected one item from ${JSON.stringify(text)}`);
	return all[0]!;
};

describe("parseTrackList lines", () => {
	it("reads plain lines and every bullet style", () => {
		assert.deepEqual(items("Two Sum\n- Valid Anagram\n* Group Anagrams\n+ Top K\n1. Product of Array\n2) Longest Run").map((i) => i.title), [
			"Two Sum", "Valid Anagram", "Group Anagrams", "Top K", "Product of Array", "Longest Run",
		]);
	});

	it("reads checkboxes, and [x] means done", () => {
		const all = items("- [ ] Two Sum\n- [x] Valid Anagram\n- [X] Group Anagrams\n[x] Top K");
		assert.deepEqual(all.map((i) => [i.title, i.done]), [["Two Sum", false], ["Valid Anagram", true], ["Group Anagrams", true], ["Top K", true]]);
	});

	it("reads [Title](URL)", () => {
		const i = one("- [Two Sum](https://leetcode.com/problems/two-sum/)");
		assert.equal(i.title, "Two Sum");
		assert.equal(i.url, "https://leetcode.com/problems/two-sum/");
	});

	it("keeps a markdown link inside a checkbox", () => {
		const i = one("- [x] [Two Sum](https://leetcode.com/problems/two-sum/)");
		assert.equal(i.title, "Two Sum");
		assert.equal(i.done, true);
	});

	it("reads Title - URL, Title: URL and Title | URL", () => {
		for (const sep of [" - ", ": ", " | "]) {
			const i = one(`Two Sum${sep}https://leetcode.com/problems/two-sum/`);
			assert.equal(i.title, "Two Sum", `separator ${sep}`);
			assert.equal(i.url, "https://leetcode.com/problems/two-sum/");
		}
	});

	it("takes a title from the last path slug of a bare URL", () => {
		const i = one("https://leetcode.com/problems/two-sum/");
		assert.equal(i.title, "Two Sum");
		assert.equal(i.url, "https://leetcode.com/problems/two-sum/");
		assert.equal(one("- https://example.com/learn/binary_search.html?x=1").title, "Binary Search");
		assert.equal(one("https://leetcode.com/problems/valid-anagram/description/").title, "Valid Anagram");
		assert.equal(one("https://example.com").title, "Example.com");
	});

	it("finds a difficulty word anywhere and removes it from the title", () => {
		const cases: [string, string, string][] = [
			["Two Sum - Easy", "Two Sum", "easy"],
			["Merge Intervals [Medium]", "Merge Intervals", "medium"],
			["Trapping Rain Water (HARD)", "Trapping Rain Water", "hard"],
			["- [x] Two Sum (hard) https://leetcode.com/problems/two-sum/", "Two Sum", "hard"],
			["[Two Sum](https://leetcode.com/problems/two-sum/) - Medium", "Two Sum", "medium"],
		];
		for (const [line, title, difficulty] of cases) {
			const i = one(line);
			assert.equal(i.title, title, line);
			assert.equal(i.difficulty, difficulty, line);
		}
	});

	it("does not read a difficulty inside a link or inside a longer word", () => {
		const i = one("Two Sum https://example.com/hard-problems/two-sum");
		assert.equal(i.difficulty, undefined);
		assert.equal(i.url, "https://example.com/hard-problems/two-sum");
		assert.equal(one("Hardware basics").difficulty, undefined);
		assert.equal(one("Hardware basics").title, "Hardware basics");
	});

	it("drops emphasis marks and trims long titles", () => {
		assert.equal(one("- **Two Sum**").title, "Two Sum");
		assert.equal(one("x".repeat(500)).title.length, 200);
	});

	it("skips blank lines and lines with no letters", () => {
		const parsed = parseTrackList("\n\nTwo Sum\n---\n\n123\n|---|---|\n");
		assert.equal(parsed.units.flatMap((u) => u.items).length, 1);
		assert.equal(parsed.skipped, 3);
	});
});

describe("parseTrackList difficulty words", () => {
	const titles = (text: string, kind: "problem" | "lesson") => parseTrackList(text, kind).units.flatMap((u) => u.items);

	it("lessons keep every word and get no difficulty", () => {
		for (const [line, title] of [["Hard Drives and Storage", "Hard Drives and Storage"], ["Easy Does It", "Easy Does It"], ["Sorting - Medium", "Sorting - Medium"], ["Graphs (Hard)", "Graphs (Hard)"]] as const) {
			const [i] = titles(line, "lesson");
			assert.equal(i!.title, line, line);
			assert.equal(i!.title, title);
			assert.equal(i!.difficulty, undefined, line);
		}
	});

	it("problems strip only a bracketed or trailing difficulty", () => {
		const cases: [string, string, string | undefined][] = [
			["Two Sum (Medium)", "Two Sum", "medium"],
			["Two Sum [Hard]", "Two Sum", "hard"],
			["Two Sum - Easy", "Two Sum", "easy"],
			["Two Sum | Medium", "Two Sum", "medium"],
			["Two Sum: Hard", "Two Sum", "hard"],
			["Two Sum Easy", "Two Sum", "easy"],
			["Hard-coded values", "Hard-coded values", undefined],
			["Hard Drives and Storage", "Hard Drives and Storage", undefined],
			["Easy: Two Sum", "Easy: Two Sum", undefined],
		];
		for (const [line, title, difficulty] of cases) {
			const [i] = titles(line, "problem");
			assert.equal(i!.title, title, line);
			assert.equal(i!.difficulty, difficulty, line);
		}
	});
});

describe("parseTrackList links and structure", () => {
	it("understands every markdown link on a line", () => {
		const i = one("[Two Sum](https://leetcode.com/problems/two-sum/) | [Solution](https://youtube.com/watch?v=abc)");
		assert.equal(i.title, "Two Sum");
		assert.equal(i.url, "https://leetcode.com/problems/two-sum/");
		const j = one("- [x] [Two Sum](https://leetcode.com/problems/two-sum/) - [Video](https://youtube.com/x), [Notes](https://example.com/n) - Medium");
		assert.equal(j.title, "Two Sum");
		assert.equal(j.url, "https://leetcode.com/problems/two-sum/");
		assert.equal(j.difficulty, "medium");
		assert.equal(j.done, true);
	});

	it("treats indented sub-bullets as notes", () => {
		const parsed = parseTrackList("- Two Sum\n  - use a hash map\n\t- watch the video\n    * more notes\n- Three Sum\n   1. a note");
		assert.deepEqual(parsed.units.flatMap((u) => u.items.map((i) => i.title)), ["Two Sum", "Three Sum"]);
	});

	it("skips markdown table header and separator rows, and reads data rows", () => {
		const table = "| # | Problem | Link |\n|---|:---:|---|\n| 1 | Two Sum | https://leetcode.com/problems/two-sum/ |\n| 2 | [Valid Anagram](https://leetcode.com/problems/valid-anagram/) | Easy |\n| 3 | Group Anagrams | |";
		const all = items(table);
		assert.deepEqual(all.map((i) => i.title), ["Two Sum", "Valid Anagram", "Group Anagrams"]);
		assert.equal(all[0]!.url, "https://leetcode.com/problems/two-sum/");
		assert.equal(all[1]!.url, "https://leetcode.com/problems/valid-anagram/");
		assert.equal(all[2]!.url, undefined);
	});
});

describe("parseTrackList units", () => {
	it("makes one unit named All items when there are no headings", () => {
		const parsed = parseTrackList("Two Sum\nThree Sum");
		assert.deepEqual(parsed.units.map((u) => [u.title, u.items.length]), [["All items", 2]]);
	});

	it("turns every heading into a unit", () => {
		const parsed = parseTrackList("# Striver Sheet\n## Arrays\n- Two Sum\n- Three Sum\n### Strings\n- Anagram\n## Empty\n## Trees\n- Inorder");
		assert.deepEqual(parsed.units.map((u) => [u.title, u.items.map((i) => i.title)]), [
			["Arrays", ["Two Sum", "Three Sum"]],
			["Strings", ["Anagram"]],
			["Trees", ["Inorder"]],
		]);
	});

	it("keeps items that come before the first heading in All items", () => {
		const parsed = parseTrackList("Warm up\n## Arrays\nTwo Sum");
		assert.deepEqual(parsed.units.map((u) => u.title), ["All items", "Arrays"]);
	});

	it("keeps a heading's link text and drops trailing hashes", () => {
		const parsed = parseTrackList("## [Arrays](https://example.com/a) ##\nTwo Sum");
		assert.equal(parsed.units[0]!.title, "Arrays");
	});
});

describe("parseTrackList limits", () => {
	it("keeps 1000 items and counts the rest as skipped", () => {
		const text = Array.from({ length: 1005 }, (_, n) => `Problem number ${n}`).join("\n");
		const parsed = parseTrackList(text);
		assert.equal(parsed.units.flatMap((u) => u.items).length, 1000);
		assert.equal(parsed.skipped, 5);
	});

	it("finds nothing in empty text", () => {
		assert.deepEqual(parseTrackList("  \n\n"), { units: [], skipped: 0 });
	});
});

const NOW = new Date("2026-11-09T10:00:00.000Z");
const parsed = parseTrackList("# Arrays\n- [x] Two Sum - Easy\n- Three Sum (medium)\n- Rain Water [hard]\n- Plain one\n# Graphs\n- Islands");

function build(over: Partial<Parameters<typeof importToCourse>[1]> = {}) {
	return importToCourse(parsed, { title: "Striver A2Z Sheet", kind: "problem", id: "c-ab12", existingCodes: [], now: NOW, ...over });
}

describe("importToCourse", () => {
	it("numbers sections <unit>.<n> under their unit", () => {
		const { course } = build();
		assert.deepEqual(course.sections.map((s) => [s.id, s.chapter, s.chapterTitle, s.title]), [
			["1.1", 1, "Arrays", "Two Sum"],
			["1.2", 1, "Arrays", "Three Sum"],
			["1.3", 1, "Arrays", "Rain Water"],
			["1.4", 1, "Arrays", "Plain one"],
			["2.1", 2, "Graphs", "Islands"],
		]);
	});

	it("marks problems with their difficulty and minutes", () => {
		const { course } = build();
		assert.ok(course.sections.every((s) => s.kind === "problem"));
		assert.deepEqual(course.sections.map((s) => [s.difficulty, s.minutes]), [["easy", 15], ["medium", 25], ["hard", 40], [undefined, 20], [undefined, 20]]);
	});

	it("makes lessons without a kind, at 30 minutes", () => {
		const { course } = build({ kind: "lesson" });
		assert.ok(course.sections.every((s) => s.kind === undefined && s.difficulty === undefined && s.minutes === 30));
	});

	it("lists the done items", () => {
		assert.deepEqual(build().doneIds, ["1.1"]);
	});

	it("is an imported track with no materials", () => {
		const { course } = build();
		assert.equal(course.origin, "imported");
		assert.deepEqual(course.materials, []);
		assert.equal(course.id, "c-ab12");
		assert.equal(course.title, "Striver A2Z Sheet");
		assert.equal(course.createdAt, NOW.toISOString());
	});

	it("takes the code from the title's initials, made unique", () => {
		assert.equal(build().course.code, "SAS");
		assert.equal(build({ title: "Dynamic Programming Patterns Handbook Extra" }).course.code, "DPPH");
		assert.equal(build({ title: "Blind 75" }).course.code, "BLI");
		assert.equal(build({ title: "Algorithms" }).course.code, "ALG");
		assert.equal(build({ title: "Striver A2Z Sheet", existingCodes: ["SAS"] }).course.code, "SAS2");
	});

	it("passes parseCourseDefinition unchanged", () => {
		const { course } = build();
		assert.deepEqual(parseCourseDefinition(JSON.parse(JSON.stringify(course))), course);
		const withLinks = importToCourse(parseTrackList("Two Sum - https://leetcode.com/problems/two-sum/"), { title: "L", kind: "problem", id: "c-xy99", existingCodes: [], now: NOW });
		assert.equal(withLinks.course.sections[0]!.url, "https://leetcode.com/problems/two-sum/");
		assert.deepEqual(parseCourseDefinition(JSON.parse(JSON.stringify(withLinks.course))), withLinks.course);
	});
});

describe("trackNameFrom", () => {
	it("suggests the first heading, and nothing when there is none", () => {
		assert.equal(trackNameFrom("\n## Striver Sheet ##\n- A\n# Later"), "Striver Sheet");
		assert.equal(trackNameFrom("- Two Sum\n- Three Sum"), "");
	});
});
