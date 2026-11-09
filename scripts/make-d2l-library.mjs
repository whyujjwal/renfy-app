#!/usr/bin/env node
/**
 * Build courses/library/d2l.json, the ready-made "Dive into Deep Learning"
 * course anyone can add, from the converted book's sections.json.
 *
 * Only titles, d2l.ai links and word counts are copied; no book text. The
 * lessons read the pages on d2l.ai with web_fetch.
 *
 *   node scripts/make-d2l-library.mjs [path/to/sections.json]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = process.argv[2] ?? path.join(os.homedir(), "Learning", "d2l", "sections.json");
const rows = JSON.parse(fs.readFileSync(source, "utf-8"));

const course = {
	id: "d2l",
	code: "D2L",
	title: "Dive into Deep Learning",
	url: "https://d2l.ai",
	summary:
		"The open deep learning book from d2l.ai: the ideas, the maths and runnable PyTorch code, " +
		"from linear regression to transformers and beyond.",
	origin: "library",
	materials: [
		{
			id: "book",
			title: "Dive into Deep Learning",
			author: "Aston Zhang, Zachary C. Lipton, Mu Li and Alexander J. Smola",
			url: "https://d2l.ai",
			kind: "book",
			free: true,
			why: "A free, open book that teaches deep learning with maths you can follow and code you can run.",
		},
	],
	sections: rows.map((s) => ({
		id: s.id,
		chapter: s.chapter,
		chapterTitle: s.chapterTitle,
		title: s.title,
		isIntro: s.isIntro === true,
		framework: s.framework || "PyTorch",
		url: s.url,
		words: s.words,
		materialId: "book",
	})),
};

const out = path.join(root, "courses", "library", "d2l.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(course, null, "\t")}\n`);
console.log(`wrote ${out} (${course.sections.length} sections)`);
