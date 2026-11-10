"use client";

/**
 * THE WORKOUT RACK (Renfy mind gym): today's three sets, each a piece of
 * equipment a learner can pick. Each set is a real button (name, one line of
 * detail, pressed when selected), so the rack works from the keyboard and
 * for screen readers; the 3D scene is decoration drawn behind the buttons.
 *
 * It first draws the sets as pictures. After mount it loads the live scene
 * (rack-scene.ts, three.js) and fades it in over them; if WebGL is missing or
 * the context is lost, the pictures stay and nothing else changes.
 */
import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "lucide-react";
import { Equipment } from "@/components/gym/equipment-img";
import type { RackHandle, RackState } from "@/components/gym/rack-scene";
import { takeJustFinished } from "@/components/gym/just-finished";
import { cn } from "@/lib/utils";
import type { SetKey, TodaySet } from "@/src/core";

export function WorkoutRack({
	sets,
	selected,
	onSelect,
	className = "",
}: {
	sets: readonly TodaySet[];
	selected: SetKey | null;
	onSelect: (key: SetKey) => void;
	className?: string;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const handle = useRef<RackHandle | null>(null);
	const [live, setLive] = useState(false);
	const [hovered, setHovered] = useState<number | null>(null);

	// The set the learner just finished (left a "Set complete" panel for Today): its tick pops in once.
	const [popKey, setPopKey] = useState<SetKey | null>(null);
	const taken = useRef<SetKey | null | undefined>(undefined);
	useEffect(() => {
		// Read once: development runs effects twice, and the second read would find the flag gone.
		if (taken.current === undefined) taken.current = takeJustFinished();
		setPopKey(taken.current);
		if (!taken.current) return;
		// The pop is an arrival's, played once; after it the set is an ordinary done set.
		const t = setTimeout(() => setPopKey(null), 3000);
		return () => clearTimeout(t);
	}, []);

	const state: RackState = {
		slots: sets.map((s) => ({ equipment: s.equipment, state: s.state, ...(s.key === popKey ? { pop: true } : {}) })),
		selected: sets.findIndex((s) => s.key === selected),
		hovered,
	};
	const stateRef = useRef(state);
	stateRef.current = state;
	const stateKey = `${state.slots.map((s) => `${s.equipment}:${s.state}${s.pop ? "!" : ""}`).join("|")}/${state.selected}/${hovered ?? ""}`;

	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		let dead = false;
		const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		import("@/components/gym/rack-scene")
			.then(({ mountRack }) => {
				if (dead) return;
				handle.current = mountRack(el, stateRef.current, {
					still,
					onLost: () => {
						handle.current?.dispose();
						handle.current = null;
						setLive(false);
					},
				});
				setLive(true);
			})
			.catch(() => {
				// No WebGL (or the scene failed to build): the pictures stay.
				handle.current = null;
			});
		return () => {
			dead = true;
			handle.current?.dispose();
			handle.current = null;
		};
	}, []);

	useEffect(() => {
		handle.current?.set(stateRef.current);
	}, [stateKey, live]);

	return (
		<div data-testid="workout-rack" data-live={live ? "" : undefined} className={cn("relative w-full select-none", className)}>
			<canvas
				ref={canvas}
				aria-hidden="true"
				className={cn("pointer-events-none absolute inset-x-0 top-0 aspect-[7/4] w-full transition-opacity duration-500", live ? "opacity-100" : "opacity-0")}
			/>
			<ol className="relative grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, sets.length)}, minmax(0, 1fr))` }}>
				{sets.map((set, i) => {
					const on = set.key === selected;
					return (
						<li key={set.key} className="min-w-0">
							<button
								type="button"
								data-testid={`rack-${set.key}`}
								data-state={set.state}
								aria-pressed={on}
								onClick={() => onSelect(set.key)}
								onPointerEnter={() => setHovered(i)}
								onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
								onFocus={() => setHovered(i)}
								onBlur={() => setHovered((h) => (h === i ? null : h))}
								className="group flex w-full cursor-pointer flex-col items-center rounded-2xl pb-2 text-center"
							>
								{/* The picture of the set: what shows before (or without) the live scene. */}
								<span className="flex aspect-[7/12] w-full items-end justify-center pb-[14%]">
									<Equipment
										kind={set.equipment}
										size={on ? 168 : 132}
										className={cn(
											"h-auto transition-[opacity,transform] duration-300",
											on ? "w-[74%] max-w-[168px]" : "w-[58%] max-w-[132px]",
											on && !live && "rf-float",
											set.state === "rest" && "opacity-35 grayscale",
											live && "opacity-0",
										)}
									/>
								</span>
								<span
									className={cn(
										"font-display block text-[17px] font-bold leading-tight transition-colors",
										on ? "text-[var(--gym-cobalt-text)]" : set.state === "rest" ? "text-muted-foreground" : "text-foreground group-hover:text-[var(--gym-cobalt-text)]",
									)}
								>
									{set.title}
								</span>
								<span className={cn("mt-0.5 flex items-center gap-1 px-1.5 text-[12px] leading-snug sm:text-[13px]", set.state === "done" ? "font-semibold text-success" : "text-muted-foreground")}>
									{set.state === "done" && <CheckIcon className="size-3.5" strokeWidth={3} aria-hidden="true" />}
									{set.line}
								</span>
							</button>
						</li>
					);
				})}
			</ol>
		</div>
	);
}
