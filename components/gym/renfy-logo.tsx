"use client";

import { useEffect, useRef } from "react";
import { LOGO_BLANK_SRC } from "./palette.ts";

/**
 * Where the eye sits in the logo image, as fractions of its size. Printed by
 * scripts/render-equipment.mjs; update it if the logo's pose changes.
 */
export const LOGO_EYE_AT = { x: 0.43, y: 0.3116, r: 0.1029 } as const;

/**
 * THE RENFY LOGO: a one-eyed R whose leg is a dumbbell. The picture has a
 * blank eye; the pupil is drawn here so it can follow the pointer and blink.
 * With reduced motion (or `still`) it rests looking at the page.
 */
export function RenfyLogo({ size = 40, still = false, className = "" }: { size?: number; still?: boolean; className?: string }) {
	const pupil = useRef<HTMLSpanElement>(null);
	const eye = size * LOGO_EYE_AT.r * 2;
	const dot = eye * 0.52;
	const reach = eye * 0.2;

	useEffect(() => {
		if (still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let frame = 0;
		const onMove = (e: PointerEvent) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const el = pupil.current;
				const host = el?.parentElement;
				if (!el || !host) return;
				const box = host.getBoundingClientRect();
				const dx = e.clientX - (box.left + box.width * LOGO_EYE_AT.x);
				const dy = e.clientY - (box.top + box.height * LOGO_EYE_AT.y);
				const far = Math.hypot(dx, dy) || 1;
				const pull = Math.min(1, far / 140) * reach;
				el.style.transform = `translate(${((dx / far) * pull).toFixed(2)}px, ${((dy / far) * pull).toFixed(2)}px)`;
			});
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", onMove);
		};
	}, [still, reach]);

	return (
		<span aria-hidden="true" data-testid="renfy-logo" className={`relative inline-block shrink-0 select-none ${className}`} style={{ width: size, height: size }}>
			{/* A small picture rendered ahead of time and served as is: nothing for next/image to optimise. */}
			{/* eslint-disable-next-line @next/next/no-img-element */}
			<img src={LOGO_BLANK_SRC} alt="" width={size} height={size} draggable={false} className="block" />
			<span
				ref={pupil}
				className="absolute transition-transform duration-100 ease-out"
				style={{
					left: size * LOGO_EYE_AT.x - dot / 2,
					top: size * LOGO_EYE_AT.y - dot / 2,
					width: dot,
					height: dot,
					transform: `translate(${(reach * 0.75).toFixed(2)}px, ${(reach * 0.1).toFixed(2)}px)`,
				}}
			>
				<span className={`relative block size-full rounded-full bg-[#1b1d26] ${still ? "" : "rf-blink"}`}>
					<span className="absolute rounded-full bg-white" style={{ left: "18%", top: "14%", width: "30%", height: "30%" }} />
				</span>
			</span>
		</span>
	);
}
