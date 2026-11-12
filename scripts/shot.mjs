// Screenshot a page for checking UI work.
//   node scripts/shot.mjs <out.png> <url> [--w 390|1280] [--h 900] [--dark] [--full] [--cookie "name=value"] [--wait 800] [--click "css"]
// Uses the system Chrome through puppeteer-core borrowed (read-only) from the old app's node_modules.
import puppeteer from "/Users/ujjwalraj/Developer/renfy/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";

const a = process.argv.slice(2);
const [out, url] = a;
if (!out || !url) {
	console.error("usage: node scripts/shot.mjs <out.png> <url> [--w 390] [--dark] [--full] [--cookie name=value]");
	process.exit(2);
}
const opt = (n, d) => {
	const i = a.indexOf(`--${n}`);
	return i === -1 ? d : a[i + 1];
};
const w = Number(opt("w", "1280"));
const h = Number(opt("h", w < 600 ? "844" : "900"));
const browser = await puppeteer.launch({
	executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	headless: true,
	args: ["--hide-scrollbars"],
});
try {
	const page = await browser.newPage();
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text());
	});
	await page.emulateMediaFeatures([
		{ name: "prefers-color-scheme", value: a.includes("--dark") ? "dark" : "light" },
		{ name: "prefers-reduced-motion", value: "reduce" },
	]);
	await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
	const cookie = opt("cookie", null);
	if (cookie) {
		const [name, ...rest] = cookie.split("=");
		const u = new URL(url);
		await page.setCookie({ name, value: rest.join("="), domain: u.hostname, path: "/" });
	}
	await page.goto(url, { waitUntil: "networkidle2", timeout: 90000 });
	const click = opt("click", null);
	if (click) {
		await page.click(click);
		await new Promise((r) => setTimeout(r, 500));
	}
	await new Promise((r) => setTimeout(r, Number(opt("wait", "800"))));
	const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	await page.screenshot({ path: out, fullPage: a.includes("--full") });
	console.log(`${out} overflowX=${overflowX}${errors.length ? `\npage errors:\n${[...new Set(errors)].slice(0, 8).join("\n")}` : ""}`);
} finally {
	await browser.close();
}
