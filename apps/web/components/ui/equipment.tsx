import { cn } from "@/lib/cn";

/** Pre-rendered clay pictures from @renfy/tokens, copied to public/gym. */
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

export function Equipment({ kind, size = 96, float = false, className }: { kind: EquipmentKind; size?: number; float?: boolean; className?: string }) {
	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={`/gym/${kind}.webp`}
			alt=""
			aria-hidden="true"
			width={size}
			height={size}
			draggable={false}
			className={cn("pointer-events-none select-none object-contain", float && "rf-float", className)}
			style={{ width: size, height: size }}
		/>
	);
}
