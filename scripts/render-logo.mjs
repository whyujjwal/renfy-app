#!/usr/bin/env node
// Renders the Renfy logo (components/gym/logo-art.ts) to the two icon files
// the app ships, both a white mark on a blue tile:
//
//   node scripts/render-logo.mjs
//
// app/icon.png          256 px, the tile edge to edge (the browser tab icon)
// electron/dev-icon.png 1024 px, the tile on Apple's icon grid (the Dock)
//
// A developer tool, not part of the build. Run it again after changing the
// logo. Inside the app the logo is drawn live by components/gym/renfy-logo.tsx.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { tileBody } from "../components/gym/logo-art.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function png(svg, px) {
	return new Resvg(svg, { fitTo: { mode: "width", value: px }, background: "rgba(0,0,0,0)" }).render().asPng();
}

const tab = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">${tileBody()}</svg>`;

// The Dock: an 824 px tile in 1024 with the soft shadow every Dock icon has.
const pad = 100;
const side = 1024 - pad * 2;
const dock = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
	<defs><filter id="s" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#14161e" flood-opacity="0.25"/></filter></defs>
	<g filter="url(#s)"><svg x="${pad}" y="${pad}" width="${side}" height="${side}" viewBox="0 0 100 100">${tileBody()}</svg></g>
</svg>`;

writeFileSync(join(root, "app/icon.png"), png(tab, 256));
writeFileSync(join(root, "electron/dev-icon.png"), png(dock, 1024));
console.log("Wrote app/icon.png and electron/dev-icon.png.");
