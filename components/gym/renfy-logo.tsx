import { LOGO } from "./logo-art.ts";

/**
 * THE RENFY LOGO: a post and a ball that make a lowercase r (see
 * logo-art.ts). It takes the blue of the current mode (`text-primary`), so it
 * is the light-mode blue on the light page and the brighter blue on the dark.
 */
export function RenfyLogo({ size = 40, className = "" }: { size?: number; className?: string }) {
	const { post, ball } = LOGO;
	return (
		<svg
			aria-hidden="true"
			data-testid="renfy-logo"
			viewBox="0 0 100 100"
			width={size}
			height={size}
			className={`inline-block shrink-0 select-none text-primary ${className}`}
		>
			<rect x={post.x} y={post.y} width={post.w} height={post.h} rx={post.w / 2} fill="currentColor" />
			<circle cx={ball.cx} cy={ball.cy} r={ball.r} fill="currentColor" />
		</svg>
	);
}
