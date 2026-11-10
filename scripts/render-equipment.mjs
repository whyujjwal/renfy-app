#!/usr/bin/env node
// Renders the mind-gym equipment (components/gym/equipment.ts) to images.
//
//   node scripts/render-equipment.mjs
//
// A developer tool, not part of the build: it needs Google Chrome (set
// CHROME_PATH if it is somewhere unusual). It writes public/gym/*.webp, the
// app icon (app/icon.png) and the desktop dev icon (electron/dev-icon.png),
// and prints where the logo's eye is so components/gym/renfy-logo.tsx can
// place the moving pupil. Run it again after changing an object.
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
	const { files, eye } = await page.evaluate("window.__gym()");
	const out = join(root, "public/gym");
	mkdirSync(out, { recursive: true });
	const save = (path, dataUrl) => writeFileSync(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
	let bytes = 0;
	for (const [name, url] of Object.entries(files)) {
		const target = name === "icon-256.png" ? join(root, "app/icon.png") : name === "dock-1024.png" ? join(root, "electron/dev-icon.png") : join(out, name);
		save(target, url);
		bytes += Buffer.byteLength(url) * 0.75;
	}
	console.log(`${Object.keys(files).length} images written (${Math.round(bytes / 1024)} KB).`);
	console.log("logo eye (fractions of the image):", JSON.stringify(eye));
} finally {
	await browser.close();
}
