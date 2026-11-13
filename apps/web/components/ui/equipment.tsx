import { equipmentScene } from "@renfy/art";
import { cn } from "@/lib/cn";
import { Art } from "./art";

/**
 * The gym equipment, drawn flat from @renfy/art. The coloured kettlebells are one kettlebell and
 * the coloured closed books one closed book; the names stay so the places that pick them still do.
 */
export type EquipmentKind =
	| "cards"
	| "book"
	| "cube"
	| "dumbbell"
	| "notebook"
	| "pencil"
	| "stopwatch"
	| "molecule"
	| `kettlebell-${"cobalt" | "coral" | "mint" | "violet" | "sun" | "ghost"}`
	| `book-closed-${"cobalt" | "coral" | "mint" | "violet" | "sun"}`;

/** Every piece of equipment, by name. */
export const EQUIPMENT_KINDS: readonly EquipmentKind[] = [
	"cards",
	"book",
	"cube",
	"dumbbell",
	"notebook",
	"pencil",
	"stopwatch",
	"molecule",
	"kettlebell-cobalt",
	"kettlebell-coral",
	"kettlebell-mint",
	"kettlebell-violet",
	"kettlebell-sun",
	"kettlebell-ghost",
	"book-closed-cobalt",
	"book-closed-coral",
	"book-closed-mint",
	"book-closed-violet",
	"book-closed-sun",
];

/**
 * A piece of equipment on its pale sky tile. It is decoration, hidden from screen readers. `dim`
 * shows it grey at half strength, for a set that is not yet the learner's turn; the ghost
 * kettlebell (a day not studied) is always drawn that way.
 */
export function Equipment({
	kind,
	size = 96,
	float = false,
	dim = false,
	className,
}: {
	kind: EquipmentKind;
	size?: number;
	float?: boolean;
	dim?: boolean;
	className?: string;
}) {
	return (
		<Art
			scene={equipmentScene(kind)}
			size={size}
			grain={size >= 48}
			className={cn(
				"pointer-events-none select-none rounded-[25%]",
				float && "rf-float",
				(dim || kind === "kettlebell-ghost") && "grayscale opacity-50",
				className,
			)}
		/>
	);
}
