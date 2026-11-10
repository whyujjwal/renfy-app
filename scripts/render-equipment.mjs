#!/usr/bin/env node
// Renders the mind-gym equipment (components/gym/equipment.ts) to images.
//
//   node scripts/render-equipment.mjs
//
// A developer tool, not part of the build: it needs Google Chrome (set
// CHROME_PATH if it is somewhere unusual). It writes public/gym/*.webp. Run it
// again after changing an object. The logo is flat now and has its own
// script: scripts/render-logo.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const bundle = await build({
	entryPoints: [join(root, "scripts/gym-render-entry.ts")],
	bundle: true,
	format: "esm",
	platform: "browser",
	target: "es2022",
	write: false,
	logLevel: "error",
});

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--enable-unsafe-swiftshader", "--hide-scrollbars"] });
try {
	const page = await browser.newPage();
	page.on("pageerror", (err) => console.error("page error:", err.message));
	await page.setContent("<!doctype html><html><body></body></html>");
	await page.addScriptTag({ content: bundle.outputFiles[0].text, type: "module" });
	await page.waitForFunction("typeof window.__gym === 'function'");
	const { files } = await page.evaluate("window.__gym()");
	const out = join(root, "public/gym");
	mkdirSync(out, { recursive: true });
	const save = (path, dataUrl) => writeFileSync(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
	let bytes = 0;
	for (const [name, url] of Object.entries(files)) {
		save(join(out, name), url);
		bytes += Buffer.byteLength(url) * 0.75;
	}
	console.log(`${Object.keys(files).length} images written (${Math.round(bytes / 1024)} KB).`);
} finally {
	await browser.close();
}
