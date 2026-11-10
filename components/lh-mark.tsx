import { RenfyLogo } from "@/components/gym/renfy-logo";

/**
 * LhMark — the Renfy mark held still: the flat one-eyed R whose leg is a
 * dumbbell. The sidebar uses RenfyLogo, whose eye moves; this is the plain
 * version for anywhere else a mark is wanted.
 */
export function LhMark({ className = "", size = 28 }: { className?: string; size?: number }) {
	return <RenfyLogo still size={size} className={className} />;
}
