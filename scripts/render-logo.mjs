#!/usr/bin/env node
// Renders the flat Renfy logo (components/gym/logo-art.ts) to the two icon
// files the app ships:
//
//   node scripts/render-logo.mjs
//
// app/icon.png         256 px, the logo on its own (the browser tab icon)
// electron/dev-icon.png 1024 px, the logo on a white macOS tile (the Dock)
//
// A developer tool, not part of the build. Run it again after changing the
// logo. Inside the app the logo is drawn live by components/gym/renfy-logo.tsx.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { logoBody, renfyLogoSvg } from "../components/gym/logo-art.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function png(svg, px) {
	return new Resvg(svg, { fitTo: { mode: "width", value: px }, background: "rgba(0,0,0,0)" }).render().asPng();
}

// The Dock tile: flat white on Apple's icon grid (an 824 px square in 1024),
// with the soft shadow every Dock icon has. The logo sits inside it.
function tile() {
	const pad = 100;
	const side = 1024 - pad * 2;
	const inner = side * 0.84;
	const at = (1024 - inner) / 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
	<defs><filter id="s" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#14161e" flood-opacity="0.22"/></filter></defs>
	<rect x="${pad}" y="${pad}" width="${side}" height="${side}" rx="${side * 0.225}" fill="#ffffff" filter="url(#s)"/>
	<rect x="${pad + 1}" y="${pad + 1}" width="${side - 2}" height="${side - 2}" rx="${side * 0.225 - 1}" fill="none" stroke="#e4e6ee" stroke-width="2"/>
	<svg x="${at}" y="${at}" width="${inner}" height="${inner}" viewBox="0 0 100 100">${logoBody()}</svg>
</svg>`;
}

writeFileSync(join(root, "app/icon.png"), png(renfyLogoSvg(), 256));
writeFileSync(join(root, "electron/dev-icon.png"), png(tile(), 1024));
console.log("Wrote app/icon.png and electron/dev-icon.png.");
