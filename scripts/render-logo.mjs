#!/usr/bin/env node
// Renders the Renfy logo (components/gym/logo-art.ts) into every icon file
// the app ships. All of them are the white mark on a blue tile:
//
//   node scripts/render-logo.mjs
//
// app/icon.png           256 px, the tile edge to edge (the browser tab icon)
// electron/dev-icon.png  1024 px, the tile on Apple's icon grid (the Dock
//                        when Renfy runs from source)
// build/icon.icns        the same Dock picture, 16 to 1024 px (packaged Mac
//                        app, older macOS), packed with iconutil
// build/icon.icon        the Icon Composer document (packaged Mac app,
//                        macOS 26): a blue fill and one white glyph layer
// build/icon-flat.svg    the tile edge to edge, which scripts/make-icons.mjs
//                        (run at the end) turns into build/icon.ico and
//                        build/icon.png for Windows and Linux
//
// A developer tool, not part of the build: macOS only (iconutil). Run it
// again after changing the logo. Inside the app the logo is drawn live by
// components/gym/renfy-logo.tsx.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { LOGO_BLUE, logoBody, TILE_MARK_SCALE, tileBody } from "../components/gym/logo-art.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = (p) => join(root, p);

function png(svg, px) {
	return new Resvg(svg, { fitTo: { mode: "width", value: px }, background: "rgba(0,0,0,0)" }).render().asPng();
}

const svg = (px, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}">${body}</svg>`;

// The tile edge to edge: the tab icon, and the Windows/Linux source.
writeFileSync(at("app/icon.png"), png(svg(256, tileBody()), 256));
writeFileSync(at("build/icon-flat.svg"), `${svg(1024, tileBody())}\n`);

// The Dock: an 824 px tile in 1024 with the soft shadow every Dock icon has.
const pad = 100;
const side = 1024 - pad * 2;
const dock = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
	<defs><filter id="s" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#14161e" flood-opacity="0.25"/></filter></defs>
	<g filter="url(#s)"><svg x="${pad}" y="${pad}" width="${side}" height="${side}" viewBox="0 0 100 100">${tileBody()}</svg></g>
</svg>`;
writeFileSync(at("electron/dev-icon.png"), png(dock, 1024));

// build/icon.icns from the Dock picture, every size macOS asks for.
const work = mkdtempSync(join(tmpdir(), "renfy-icon-"));
try {
	const set = join(work, "icon.iconset");
	mkdirSync(set);
	for (const base of [16, 32, 128, 256, 512]) {
		writeFileSync(join(set, `icon_${base}x${base}.png`), png(dock, base));
		writeFileSync(join(set, `icon_${base}x${base}@2x.png`), png(dock, base * 2));
	}
	execFileSync("iconutil", ["-c", "icns", set, "-o", at("build/icon.icns")]);
} finally {
	rmSync(work, { recursive: true, force: true });
}

// build/icon.icon: macOS draws the glass, the shape and the shadow itself,
// so the document holds only a flat blue fill and the white mark.
const doc = at("build/icon.icon");
const assets = join(doc, "Assets");
mkdirSync(assets, { recursive: true });
for (const old of readdirSync(assets)) rmSync(join(assets, old));
const offset = (100 * (1 - TILE_MARK_SCALE)) / 2;
writeFileSync(
	join(assets, "renfy-r.svg"),
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><g transform="scale(10.24) translate(${offset} ${offset}) scale(${TILE_MARK_SCALE})">${logoBody("#ffffff")}</g></svg>\n`,
);
const channel = (i) => (parseInt(LOGO_BLUE.slice(1 + i * 2, 3 + i * 2), 16) / 255).toFixed(5);
const iconJson = {
	fill: { solid: `srgb:${channel(0)},${channel(1)},${channel(2)},1.00000` },
	groups: [
		{
			layers: [{ "image-name": "renfy-r.svg", name: "renfy-r" }],
			shadow: { kind: "neutral", opacity: 0.5 },
			translucency: { enabled: false, value: 0.5 },
		},
	],
	"supported-platforms": { circles: ["watchOS"], squares: "shared" },
};
writeFileSync(join(doc, "icon.json"), `${JSON.stringify(iconJson, null, 2)}\n`);

console.log("Wrote app/icon.png, electron/dev-icon.png, build/icon.icns, build/icon.icon and build/icon-flat.svg.");
execFileSync(process.execPath, [at("scripts/make-icons.mjs")], { stdio: "inherit" });
