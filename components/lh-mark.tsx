"use client";

import { useId } from "react";

/**
 * LhMark — the Renfy mark (renfy.org, learning fork): a rounded navy-to-blue
 * tile with a white "R" and a light-blue node at the leg's end, as in the
 * Renfy marketing icon. `size` is the rendered pixel size; the gradient id is
 * scoped with useId so several marks can share a page.
 */
export function LhMark({ className = "", size = 28 }: { className?: string; size?: number }) {
	const id = `rf-mark-${useId().replace(/:/g, "")}`;
	return (
		<svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
			<defs>
				<linearGradient id={id} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
					<stop stopColor="#0F203A" />
					<stop offset="1" stopColor="#3571F3" />
				</linearGradient>
			</defs>
			<rect width="64" height="64" rx="15" fill={`url(#${id})`} />
			<path
				d="M20 47V17h11.4c7.8 0 12.8 4.6 12.8 11.5 0 5.7-3.3 9.5-8.4 10.7L43.2 47"
				stroke="#fff"
				strokeWidth="5.4"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<circle cx="46.8" cy="47.2" r="5.2" fill="#B8D4FF" />
			<circle cx="46.8" cy="47.2" r="1.9" fill="#fff" fillOpacity="0.55" />
		</svg>
	);
}
