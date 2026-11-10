/**
 * THE MIND GYM's equipment, by name (Renfy). Pure data: safe to import on the
 * server and in tests. The 3D builders live in equipment.ts and are only ever
 * loaded in the browser.
 *
 * Each object stands for one thing a learner does: flashcards for the warm-up,
 * the open book for a lesson, the cube for a problem, the dumbbell for
 * practice, a kettlebell for a day studied. A track's object and colour come
 * from the track itself, so they are the same on every page.
 */

export type EquipmentKind =
	| "book"
	| "bookClosed"
	| "cards"
	| "dumbbell"
	| "kettlebell"
	| "cube"
	| "pencil"
	| "molecule"
	| "notebook"
	| "stopwatch"
	| "logo";

export type GymColor = "cobalt" | "coral" | "mint" | "violet" | "sun";

/** The five equipment colours, in the order tracks are given them. */
export const GYM_COLORS: readonly GymColor[] = ["cobalt", "coral", "mint", "violet", "sun"];

/** The object colours themselves (the 3D material and progress bars). */
export const GYM_HEX: Record<GymColor, string> = {
	cobalt: "#2f5bff",
	coral: "#ff6b4a",
	mint: "#2cc69a",
	violet: "#7b61ff",
	sun: "#ffc53d",
};

/** The CSS variable carrying a colour (globals.css sets one per mode). */
export function gymVar(color: GymColor): string {
	return `var(--gym-${color})`;
}

/** Kinds that come in every colour; the rest have one image. */
const COLOURED: ReadonlySet<EquipmentKind> = new Set(["bookClosed", "kettlebell"]);

const FILE: Record<EquipmentKind, string> = {
	book: "book",
	bookClosed: "book-closed",
	cards: "cards",
	dumbbell: "dumbbell",
	kettlebell: "kettlebell",
	cube: "cube",
	pencil: "pencil",
	molecule: "molecule",
	notebook: "notebook",
	stopwatch: "stopwatch",
	logo: "logo",
};

/** Every image the renderer writes into public/gym (without the folder). */
export function equipmentFiles(): string[] {
	const names: string[] = [];
	for (const kind of Object.keys(FILE) as EquipmentKind[]) {
		if (COLOURED.has(kind)) for (const c of GYM_COLORS) names.push(`${FILE[kind]}-${c}.webp`);
		else names.push(`${FILE[kind]}.webp`);
	}
	names.push("kettlebell-ghost.webp", "logo-blank.webp");
	return names;
}

/** The image for one piece of equipment. A ghost kettlebell is a day not studied yet. */
export function equipmentSrc(kind: EquipmentKind, opts: { color?: GymColor; ghost?: boolean } = {}): string {
	if (kind === "kettlebell" && opts.ghost) return "/gym/kettlebell-ghost.webp";
	if (COLOURED.has(kind)) return `/gym/${FILE[kind]}-${opts.color ?? "cobalt"}.webp`;
	return `/gym/${FILE[kind]}.webp`;
}

/** The logo with a blank eye; RenfyLogo draws the pupil that moves. */
export const LOGO_BLANK_SRC = "/gym/logo-blank.webp";

function hash(text: string): number {
	let h = 0;
	for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
	return h;
}

/** A track's colour: the same on every page. Dive into Deep Learning keeps the blue. */
export function trackColor(id: string): GymColor {
	return id === "d2l" ? "cobalt" : GYM_COLORS[hash(id) % GYM_COLORS.length]!;
}

/** A track's object: the cube for a problem track, a closed book otherwise. */
export function trackEquipment(track: { id: string; unit?: "section" | "problem" }): { kind: EquipmentKind; color: GymColor } {
	return { kind: track.unit === "problem" ? "cube" : "bookClosed", color: trackColor(track.id) };
}
