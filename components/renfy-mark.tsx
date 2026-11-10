import { RenfyLogo } from "@/components/gym/renfy-logo";

/**
 * RenfyMark — the Renfy mark (a post and a ball that make an r). The same as
 * RenfyLogo, kept under its old name for anywhere a mark is wanted.
 */
export function RenfyMark({ className = "", size = 28 }: { className?: string; size?: number }) {
	return <RenfyLogo size={size} className={className} />;
}
