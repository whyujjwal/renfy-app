// Runs inside headless Chrome (bundled by scripts/render-equipment.mjs): renders
// every piece of equipment to an image and hands the data back to Node.
import { GYM_COLORS, type EquipmentKind, type GymColor } from "../components/gym/palette.ts";
import { makeRenderer, renderSprite } from "../components/gym/stage.ts";

interface Job {
	file: string;
	kind: EquipmentKind;
	color?: GymColor;
	ghost?: boolean;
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
	return out;
}

(window as unknown as { __gym: () => Promise<unknown> }).__gym = async () => {
	const renderer = makeRenderer(document.createElement("canvas"), 320, 320, 1);
	const files: Record<string, string> = {};
	for (const j of jobs()) files[j.file] = renderSprite(renderer, j.kind, { color: j.color, ghost: j.ghost }, j.px).url;
	return { files };
};
