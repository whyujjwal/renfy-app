"use client";

import { useEffect, useRef } from "react";
import { LOGO, LOGO_COLORS, plateRect } from "./logo-art.ts";

/**
 * THE RENFY LOGO: a one-eyed R whose leg is a dumbbell, drawn flat (see
 * logo-art.ts). The pupil follows the pointer and blinks now and then. With
 * reduced motion (or `still`) it rests looking at the page. The bar takes the
 * text colour, so it shows on the dark page as well as the light one.
 */
export function RenfyLogo({ size = 40, still = false, className = "" }: { size?: number; still?: boolean; className?: string }) {
	const pupil = useRef<SVGGElement>(null);
	const { stem, eye, leg } = LOGO;
	const rest = LOGO.pupil.rest;

	useEffect(() => {
		// No matchMedia (test pages) is treated like reduced motion: the eye rests.
		if (still || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let frame = 0;
		const onMove = (e: PointerEvent) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const el = pupil.current;
				const host = el?.ownerSVGElement;
				if (!el || !host) return;
				const box = host.getBoundingClientRect();
				const dx = e.clientX - (box.left + (box.width * eye.cx) / 100);
				const dy = e.clientY - (box.top + (box.height * eye.cy) / 100);
				const far = Math.hypot(dx, dy) || 1;
				const pull = Math.min(1, far / 140) * LOGO.pupil.reach;
				// CSS lengths on an SVG element are in the drawing's own units.
				el.style.transform = `translate(${((dx / far) * pull).toFixed(2)}px, ${((dy / far) * pull).toFixed(2)}px)`;
			});
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", onMove);
		};
	}, [still, eye.cx, eye.cy]);

	return (
		<svg
			aria-hidden="true"
			data-testid="renfy-logo"
			viewBox="0 0 100 100"
			width={size}
			height={size}
			className={`inline-block shrink-0 select-none text-foreground ${className}`}
		>
			<path d={`M${leg.from.join(" ")} L${leg.to.join(" ")}`} stroke="currentColor" strokeWidth={leg.width} strokeLinecap="round" fill="none" />
			{LOGO.plates.map((p) => (
				<rect key={p.color} {...plateRect(p)} fill={p.color} />
			))}
			<rect x={stem.x} y={stem.y} width={stem.w} height={stem.h} rx={stem.w / 2} fill={LOGO_COLORS.stem} />
			<path d={LOGO.bowl} fill={LOGO_COLORS.bowl} />
			<circle cx={eye.cx} cy={eye.cy} r={eye.r} fill={LOGO_COLORS.eye} />
			<g ref={pupil} className="transition-transform duration-100 ease-out" style={{ transform: `translate(${rest.x}px, ${rest.y}px)` }}>
				<g className={still ? undefined : "rf-blink"} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
					<circle cx={eye.cx} cy={eye.cy} r={LOGO.pupil.r} fill={LOGO_COLORS.ink} />
					<circle cx={eye.cx + LOGO.pupil.glint.x} cy={eye.cy + LOGO.pupil.glint.y} r={LOGO.pupil.glint.r} fill={LOGO_COLORS.eye} />
				</g>
			</g>
		</svg>
	);
}
