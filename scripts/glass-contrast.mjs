// Measure the contrast of text that sits on ribbed glass (.rf-glass) or frosted panels (.rf-frost),
// on real rendered pixels.
//
//   node scripts/glass-contrast.mjs <baseUrl> <path>... [options]
//   pnpm check:glass http://localhost:3040 / /learn /sign-in --auth creds.json --auth-paths /today,/week
//
// Arguments
//   <baseUrl>            origin of the running app, e.g. http://localhost:3040
//   <path>...            one or more paths to check, e.g. / /learn /sign-in
// Options
//   --auth <file>        JSON { "email", "password" }; signs in through POST /api/auth/sign-in/email
//   --auth-paths a,b     comma list of paths that use the signed-in context (default: none).
//                        All other paths use a fresh context with no cookies.
//   --modes light,dark   colour schemes to emulate (default light,dark)
//   --widths 1280,375    viewport widths (default 1280,375)
//   --contrast more      also emulate prefers-contrast: more
//   --pre "<js>"        JS evaluated in the page after load, before measuring (e.g. inject a long bio)
//   --shots <dir>        where to save screenshots of failures (default <os tmpdir>/glass-contrast-shots: they can show the test learner)
// Environment: CHROME_PATH overrides the Chrome binary.
//
// Method: for each element that owns visible text and is inside .rf-glass / .rf-frost / [data-on-glass], or whose box
// overlaps one of those (a top bar lying over the glass without being inside it), the page is
// screenshotted twice, once as is and once with all text made transparent. The second shot gives the
// pixels behind the text; each pixel in the text box is compared with the element's computed colour.
// The 5th percentile ratio (worst realistic case) and the minimum are reported. Pass when the 5th
// percentile is >= 4.5:1, or >= 3:1 for large text (>= 24px, or >= 18.66px at weight >= 700).
// Exit code 1 when anything fails, 2 on bad usage.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const argv = process.argv.slice(2);
const flags = new Set(["--auth", "--auth-paths", "--modes", "--widths", "--contrast", "--shots", "--pre"]);
const opts = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
	if (flags.has(argv[i])) opts[argv[i].slice(2)] = argv[++i];
	else pos.push(argv[i]);
}
const [base, ...paths] = pos;
if (!base || paths.length === 0) {
	console.error("usage: node scripts/glass-contrast.mjs <baseUrl> <path>... [--auth file] [--auth-paths a,b] [--modes light,dark] [--widths 1280,375] [--contrast more] [--pre js] [--shots dir]");
	process.exit(2);
}
const modes = (opts.modes ?? "light,dark").split(",");
const widths = (opts.widths ?? "1280,375").split(",").map(Number);
const authPaths = new Set((opts["auth-paths"] ?? "").split(",").filter(Boolean));
const shotsDir = opts.shots ?? join(tmpdir(), "glass-contrast-shots");
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });

async function newContext(withAuth) {
	const ctx = await browser.createBrowserContext();
	if (withAuth) {
		if (!opts.auth) throw new Error("--auth <file> is required for --auth-paths");
		const creds = JSON.parse(readFileSync(opts.auth, "utf8"));
		const page = await ctx.newPage();
		await page.goto(base, { waitUntil: "domcontentloaded" });
		const status = await page.evaluate(async (c) => {
			const r = await fetch("/api/auth/sign-in/email", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ email: c.email, password: c.password }),
			});
			return r.status;
		}, { email: creds.email, password: creds.password });
		if (status >= 400) throw new Error(`sign-in failed (${status})`);
		await page.close();
	}
	return ctx;
}

// Runs in the page: list text elements on glass with their boxes and styles. An element counts when it
// is inside .rf-glass / .rf-frost / [data-on-glass], or when its text box overlaps one of their rectangles.
function collect() {
	window.scrollTo(0, 0);
	const out = [];
	const roots = [...document.querySelectorAll(".rf-glass, .rf-frost, [data-on-glass]")];
	const rects = roots.map((r) => r.getBoundingClientRect()).filter((q) => q.width > 0 && q.height > 0);
	// Every computed colour goes through a 1x1 canvas, so oklab(), color(srgb ...) and the like come out as sRGB bytes.
	const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
	cx.canvas.width = 1; cx.canvas.height = 1;
	const norm = (c) => {
		cx.clearRect(0, 0, 1, 1);
		cx.fillStyle = "#000";
		cx.fillStyle = c;
		cx.fillRect(0, 0, 1, 1);
		const d = cx.getImageData(0, 0, 1, 1).data;
		return [d[0], d[1], d[2], d[3] / 255];
	};
	for (const el of document.body.querySelectorAll("*")) {
		if (["SCRIPT", "STYLE", "SVG", "svg", "CANVAS", "IMG"].includes(el.tagName)) continue;
		const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own.length) continue;
		const cs = getComputedStyle(el);
		if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
		const range = document.createRange();
		let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
		for (const n of own) {
			range.selectNodeContents(n);
			for (const q of range.getClientRects()) {
				if (q.width < 1 || q.height < 1) continue;
				l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
			}
		}
		if (r < l) continue;
		const inside = roots.some((root) => root.contains(el));
		const overlaps = rects.some((q) => l < q.right && r > q.left && t < q.bottom && b > q.top);
		if (!inside && !overlaps) continue;
		// effective opacity from ancestors
		let op = 1;
		for (let p = el; p; p = p.parentElement) op *= Number(getComputedStyle(p).opacity);
		const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
		out.push({
			sel: el.tagName.toLowerCase() + (cls ? "." + cls : ""),
			text: own.map((n) => n.textContent.trim()).join(" ").slice(0, 40),
			x: Math.floor(l), y: Math.floor(t), w: Math.ceil(r - l), h: Math.ceil(b - t),
			rgba: norm(cs.color), op,
			size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) || 400,
		});
	}
	return out;
}

// Runs in the page: given a PNG of the text-hidden page, compute per-element ratios.
async function analyse({ png, items, dpr }) {
	const img = new Image();
	img.src = "data:image/png;base64," + png;
	await img.decode();
	const cv = document.createElement("canvas");
	cv.width = img.width; cv.height = img.height;
	const cx = cv.getContext("2d", { willReadFrequently: true });
	cx.drawImage(img, 0, 0);
	const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
	const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
	return items.map((it) => {
		const m = it.rgba;
		const a = m[3] * it.op;
		const x = Math.max(0, Math.round(it.x * dpr)), y = Math.max(0, Math.round(it.y * dpr));
		const w = Math.min(img.width - x, Math.round(it.w * dpr)), h = Math.min(img.height - y, Math.round(it.h * dpr));
		if (w < 1 || h < 1) return { ...it, p5: null, min: null };
		const d = cx.getImageData(x, y, w, h).data;
		const ratios = [];
		for (let i = 0; i < d.length; i += 4) {
			const br = d[i], bg = d[i + 1], bb = d[i + 2];
			const fr = m[0] * a + br * (1 - a), fg = m[1] * a + bg * (1 - a), fb = m[2] * a + bb * (1 - a);
			const L1 = lum(fr, fg, fb), L2 = lum(br, bg, bb);
			ratios.push((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05));
		}
		ratios.sort((p, q) => p - q);
		return { ...it, p5: ratios[Math.floor(ratios.length * 0.05)], min: ratios[0] };
	});
}

const HIDE = "*,*::before,*::after{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important;caret-color:transparent!important}";

const rows = [];
const failures = [];
mkdirSync(shotsDir, { recursive: true });
const ctxs = { false: await newContext(false), true: authPaths.size ? await newContext(true) : null };

for (const path of paths) {
	const ctx = ctxs[authPaths.has(path)];
	for (const mode of modes) {
		for (const width of widths) {
			const page = await ctx.newPage();
			const feat = [
				{ name: "prefers-color-scheme", value: mode },
				{ name: "prefers-reduced-motion", value: "reduce" },
			];
			if (opts.contrast) feat.push({ name: "prefers-contrast", value: opts.contrast });
			await page.emulateMediaFeatures(feat);
			await page.setViewport({ width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1 });
			await page.goto(new URL(path, base).href, { waitUntil: "networkidle2", timeout: 60000 });
			await new Promise((r) => setTimeout(r, 600));
			if (opts.pre) {
				await page.evaluate(opts.pre);
				await new Promise((r) => setTimeout(r, 200));
			}
			const finalPath = new URL(page.url()).pathname;
			const wantPath = new URL(path, base).pathname;
			const items = await page.evaluate(collect);
			const shotOpts = { fullPage: true, encoding: "base64" };
			const visible = await page.screenshot(shotOpts);
			const style = await page.addStyleTag({ content: HIDE });
			await new Promise((r) => setTimeout(r, 150));
			const hidden = await page.screenshot(shotOpts);
			await page.evaluate((el) => el.remove(), style);
			const res = await page.evaluate(analyse, { png: hidden, items, dpr: 1 });
			let worst = Infinity;
			const bad = [];
			for (const r of res) {
				if (r.p5 == null) continue;
				const large = r.size >= 24 || (r.size >= 18.66 && r.weight >= 700);
				const need = large ? 3 : 4.5;
				worst = Math.min(worst, r.p5);
				if (r.p5 < need) bad.push({ ...r, need });
			}
			const problems = [];
			if (finalPath !== wantPath) problems.push(`ended on ${finalPath}, not ${wantPath} (redirected? signed out?)`);
			if (res.filter((r) => r.p5 != null).length === 0) problems.push("measured no text");
			const tag = `${mode}${opts.contrast ? "+" + opts.contrast : ""}`;
			rows.push({ path, mode: tag, width, n: res.length, worst: worst === Infinity ? null : worst, fails: bad.length + problems.length });
			for (const pr of problems) failures.push({ path, mode: tag, width, problem: pr });
			if (bad.length || problems.length) {
				const base64 = (s) => Buffer.from(s, "base64");
				const stem = join(shotsDir, `${path.replace(/\W+/g, "_") || "root"}-${tag}-${width}`);
				writeFileSync(stem + "-visible.png", base64(visible));
				writeFileSync(stem + "-hidden.png", base64(hidden));
				for (const b of bad) failures.push({ path, mode: tag, width, ...b });
			}
			await page.close();
		}
	}
}
await browser.close();

console.log("path".padEnd(12), "mode".padEnd(12), "width".padEnd(6), "text els".padEnd(9), "worst p5", " fails");
for (const r of rows) {
	console.log(r.path.padEnd(12), r.mode.padEnd(12), String(r.width).padEnd(6), String(r.n).padEnd(9), (r.worst == null ? "-" : r.worst.toFixed(2) + ":1").padEnd(9), r.fails);
}
if (failures.length) {
	console.log(`\n${failures.length} failure(s) (screenshots in ${shotsDir}):`);
	for (const f of failures) {
		if (f.problem) { console.log(`  ${f.path} ${f.mode} ${f.width}px  ${f.problem}`); continue; }
		console.log(`  ${f.path} ${f.mode} ${f.width}px  ${f.sel} "${f.text}"  ${f.size}px/${f.weight}  p5 ${f.p5.toFixed(2)}:1 min ${f.min.toFixed(2)}:1 (needs ${f.need}:1)`);
	}
	process.exit(1);
}
console.log("\nAll glass text passes.");
