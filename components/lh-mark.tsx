import { equipmentSrc } from "@/components/gym/palette";

/**
 * LhMark — the Renfy mark as a still picture (mind gym redesign): the one-eyed
 * R whose leg is a dumbbell. The sidebar uses RenfyLogo, whose eye moves; this
 * is the plain version for anywhere else a mark is wanted.
 */
export function LhMark({ className = "", size = 28 }: { className?: string; size?: number }) {
	// A small picture rendered ahead of time and served as is: nothing for next/image to optimise.
	// eslint-disable-next-line @next/next/no-img-element
	return <img src={equipmentSrc("logo")} alt="" width={size} height={size} draggable={false} aria-hidden="true" className={`shrink-0 select-none ${className}`} />;
}
