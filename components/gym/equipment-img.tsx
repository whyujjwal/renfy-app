import { equipmentSrc, type EquipmentKind, type GymColor } from "./palette.ts";

/**
 * One piece of equipment as a picture (rendered ahead of time by
 * scripts/render-equipment.mjs). Decorative: the words beside it say what it
 * is, so screen readers skip it.
 */
export function Equipment({
	kind,
	color,
	ghost = false,
	size = 64,
	className = "",
}: {
	kind: EquipmentKind;
	color?: GymColor;
	ghost?: boolean;
	size?: number;
	className?: string;
}) {
	return (
		// A small picture rendered ahead of time and served as is: nothing for next/image to optimise.
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={equipmentSrc(kind, { color, ghost })}
			alt=""
			width={size}
			height={size}
			draggable={false}
			data-equipment={kind}
			className={`shrink-0 select-none ${className}`}
		/>
	);
}
