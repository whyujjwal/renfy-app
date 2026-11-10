/**
 * One ready-made track as a card (the welcome's shelf and the Tracks page
 * share it): a clay book in its colour (the cube for a practice track), the
 * title, a two-line summary and the size in words. With `onSelect` the whole
 * card is one button that can be chosen (the welcome). With `action` it is a
 * plain card with that control at the bottom (Tracks: the Add button).
 */
import type { ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { Equipment } from "@/components/gym/equipment-img";
import { GYM_COLORS, trackEquipment, type GymColor } from "@/components/gym/palette";
import { shelfSizeParts, type LibraryEntry } from "@/src/core";

/** Books on a shelf take the five colours in turn, so no two neighbours match. */
export function shelfColor(index: number): GymColor {
	return GYM_COLORS[index % GYM_COLORS.length]!;
}

const card = "relative flex h-full w-full gap-3 rounded-2xl border border-border bg-card p-3.5 text-left";

function Body({ entry, action, color }: { entry: LibraryEntry; action?: ReactNode; color?: GymColor }) {
	const gear = trackEquipment({ id: entry.id, unit: entry.unit });
	if (color) gear.color = color;
	const size = shelfSizeParts(entry);
	return (
		<>
			<Equipment kind={gear.kind} color={gear.color} size={60} className="mt-0.5 size-[60px] self-start" />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="font-display line-clamp-2 pr-6 text-[16px] font-bold leading-[1.2]">{entry.title}</span>
				{entry.summary && <span className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug text-muted-foreground">{entry.summary}</span>}
				<span className="mt-auto flex items-end justify-between gap-3 pt-3">
					<span className="min-w-0 text-[12.5px] leading-snug text-muted-foreground">
						{`${size.count}, `}
						<span className="whitespace-nowrap">{size.time}</span>
					</span>
					{action}
				</span>
			</span>
		</>
	);
}

export function TrackShelfCard({
	entry,
	selected = false,
	onSelect,
	action,
	color,
}: {
	entry: LibraryEntry;
	selected?: boolean;
	onSelect?: () => void;
	action?: ReactNode;
	/** Overrides the track's own colour, so neighbours on a shelf can differ. */
	color?: GymColor;
}) {
	if (!onSelect) return <div className={card}><Body entry={entry} action={action} color={color} /></div>;
	return (
		<button
			type="button"
			aria-pressed={selected}
			data-testid={`shelf-${entry.id}`}
			onClick={onSelect}
			className={`${card} cursor-pointer transition-colors hover:border-foreground/30 ${selected ? "border-transparent ring-2 ring-primary hover:border-transparent" : ""}`}
		>
			<Body entry={entry} color={color} />
			{selected && (
				<span className="absolute right-3.5 top-3.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
					<CheckIcon className="size-3.5" />
				</span>
			)}
		</button>
	);
}
