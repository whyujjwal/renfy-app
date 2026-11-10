// Runs inside headless Chrome (bundled by scripts/render-equipment.mjs): renders
// every piece of equipment to an image and hands the data back to Node.
import { GYM_COLORS, type EquipmentKind, type GymColor } from "../components/gym/palette.ts";
import { makeRenderer, renderSprite } from "../components/gym/stage.ts";

interface Job {
	file: string;
	kind: EquipmentKind;
	color?: GymColor;
	ghost?: boolean;
	pupil?: boolean;
	px: number;
}

const single: [EquipmentKind, string][] = [
	["book", "book"],
	["cards", "cards"],
	["dumbbell", "dumbbell"],
	["cube", "cube"],
	["pencil", "pencil"],
	["molecule", "molecule"],
	["notebook", "notebook"],
	["stopwatch", "stopwatch"],
];

function jobs(): Job[] {
	const out: Job[] = single.map(([kind, name]) => ({ file: `${name}.webp`, kind, px: 400 }));
	for (const color of GYM_COLORS) {
		out.push({ file: `book-closed-${color}.webp`, kind: "bookClosed", color, px: 400 });
		out.push({ file: `kettlebell-${color}.webp`, kind: "kettlebell", color, px: 256 });
	}
	out.push({ file: "kettlebell-ghost.webp", kind: "kettlebell", ghost: true, px: 256 });
	out.push({ file: "logo.webp", kind: "logo", px: 512 });
	out.push({ file: "logo-blank.webp", kind: "logo", pupil: false, px: 512 });
	return out;
}

/** A macOS-style icon tile with the logo on it. */
function tile(logo: HTMLImageElement, px: number): string {
	const c = document.createElement("canvas");
	c.width = c.height = px;
	const g = c.getContext("2d")!;
	const pad = px * 0.085;
	const side = px - pad * 2;
	const r = side * 0.225;
	g.beginPath();
	g.roundRect(pad, pad, side, side, r);
	const fill = g.createLinearGradient(0, pad, 0, px - pad);
	fill.addColorStop(0, "#ffffff");
	fill.addColorStop(1, "#e6ebff");
	g.fillStyle = fill;
	g.shadowColor = "rgba(20, 22, 30, 0.28)";
	g.shadowBlur = px * 0.03;
	g.shadowOffsetY = px * 0.012;
	g.fill();
	g.shadowColor = "transparent";
	const inner = side * 0.86;
	g.drawImage(logo, pad + (side - inner) / 2, pad + (side - inner) / 2 + side * 0.01, inner, inner);
	return c.toDataURL("image/png");
}

async function image(url: string): Promise<HTMLImageElement> {
	const img = new Image();
	img.src = url;
	await img.decode();
	return img;
}

(window as unknown as { __gym: () => Promise<unknown> }).__gym = async () => {
	const renderer = makeRenderer(document.createElement("canvas"), 320, 320, 1);
	const files: Record<string, string> = {};
	let eye: unknown = null;
	for (const j of jobs()) {
		const res = renderSprite(renderer, j.kind, { color: j.color, ghost: j.ghost, pupil: j.pupil }, j.px);
		files[j.file] = res.url;
		if (j.file === "logo-blank.webp") eye = res.eye;
	}
	const big = await image(renderSprite(renderer, "logo", {}, 1024, "image/png").url);
	files["icon-256.png"] = renderSprite(renderer, "logo", {}, 256, "image/png").url;
	files["dock-1024.png"] = tile(big, 1024);
	return { files, eye };
};
