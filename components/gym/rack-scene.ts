/**
 * THE RACK, LIVE (Renfy mind gym): today's three sets as 3D equipment on
 * pedestals. The piece that is selected stands on a raised, tinted pedestal
 * and bobs; the one under the pointer lifts and turns; a finished one wears a
 * tick; a set with nothing in it today is a pale ghost.
 *
 * BROWSER ONLY (imports three). WorkoutRack loads this with import() after it
 * has already drawn the same three sets as pictures, so the page never waits
 * on WebGL and still works without it.
 */
import * as THREE from "three";
import { buildEquipment, disposeScene, pedestal, tick } from "./equipment.ts";
import type { EquipmentKind } from "./palette.ts";
import { claimPops } from "./pop.ts";
import { lightRig, makeRenderer } from "./stage.ts";

export interface RackSlot {
	equipment: EquipmentKind;
	state: "done" | "now" | "next" | "rest";
	/** A done set whose tick pops in once (the set the learner just finished). */
	pop?: boolean;
}
export interface RackState {
	slots: RackSlot[];
	/** Index of the selected set, or -1. */
	selected: number;
	hovered: number | null;
}
export interface RackHandle {
	set: (state: RackState) => void;
	dispose: () => void;
}

/** How each piece sits on its pedestal: turn, height above the floor, size. */
export const SEAT: Partial<Record<EquipmentKind, { rot: [number, number, number]; y: number; s: number }>> = {
	cards: { rot: [0, 0.34, 0], y: 1.02, s: 1.0 },
	book: { rot: [0.7, -0.4, 0.07], y: 1.32, s: 1.0 },
	cube: { rot: [0.5, 0.62, 0], y: 1.28, s: 0.92 },
	dumbbell: { rot: [0.1, -0.52, 0.42], y: 1.18, s: 0.84 },
};
const BONE = new THREE.Color(0xf1ede4);
const TINT = new THREE.Color(0xdfe7ff);

interface Piece {
	holder: THREE.Group;
	object: THREE.Object3D;
	ped: THREE.Mesh;
	seatY: number;
	seatS: number;
	lift: number;
	grow: number;
	raise: number;
	spin: number;
	/** The finished tick, and when (seconds) it starts to pop in. */
	badge?: THREE.Object3D;
	popAt?: number;
}

const easeOutBack = (x: number) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
const ease = (from: number, to: number, k: number) => from + (to - from) * k;

export function mountRack(canvas: HTMLCanvasElement, initial: RackState, opts: { still: boolean; onLost: () => void }): RackHandle {
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	const renderer = makeRenderer(canvas, Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), dpr);
	try {
		return setUpRack(renderer, canvas, initial, opts);
	} catch (error) {
		// A failed build frees the WebGL context it took; the caller falls back to the pictures.
		renderer.dispose();
		renderer.forceContextLoss();
		throw error;
	}
}

function setUpRack(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, initial: RackState, opts: { still: boolean; onLost: () => void }): RackHandle {
	const scene = new THREE.Scene();
	const rig = lightRig(scene, renderer, { shadow: 0.13, span: 9 });
	const camera = new THREE.PerspectiveCamera(24, 7 / 4, 0.1, 100);
	const eye = new THREE.Vector3(0, 3.3, 13.4);
	const look = new THREE.Vector3(0, 1.86, 0);
	const drift = new THREE.Vector2();
	const driftTo = new THREE.Vector2();

	let state = initial;
	let pieces: Piece[] = [];
	let slotX = 3.05;
	let slotsKey = "";
	const spent = new Set<number>();

	const aim = () => {
		camera.position.set(eye.x + drift.x, eye.y + drift.y, eye.z);
		camera.lookAt(look);
		camera.updateMatrixWorld();
	};

	/** Put the outer pieces in the middle of the outer thirds of the canvas, at any shape. */
	const layout = () => {
		const w = Math.max(1, canvas.clientWidth);
		const h = Math.max(1, canvas.clientHeight);
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		drift.set(0, 0);
		aim();
		const unit = new THREE.Vector3(1, 0.9, 0).project(camera).x;
		slotX = unit > 0 ? 2 / 3 / unit : 3.05;
		const fit = Math.min(1, slotX / 3.05);
		pieces.forEach((p, i) => {
			const x = (i - (pieces.length - 1) / 2) * slotX;
			p.holder.position.x = x;
			p.ped.position.x = x;
			p.holder.userData.fit = fit;
			p.ped.userData.fit = fit;
		});
	};

	const build = () => {
		for (const p of pieces) {
			scene.remove(p.holder, p.ped);
			disposeScene(p.holder);
			disposeScene(p.ped);
		}
		pieces = state.slots.map((slot) => {
			const seat = SEAT[slot.equipment] ?? { rot: [0, 0, 0] as [number, number, number], y: 1.2, s: 0.9 };
			const object = buildEquipment(slot.equipment);
			object.rotation.set(...seat.rot);
			if (slot.state === "rest") {
				object.traverse((o) => {
					const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
					if (!m || Array.isArray(m)) return;
					m.transparent = true;
					m.opacity = 0.42;
					m.color.lerp(new THREE.Color(0xc9ccd6), 0.75);
					(o as THREE.Mesh).castShadow = false;
				});
			}
			const holder = new THREE.Group();
			holder.add(object);
			let badge: THREE.Object3D | undefined;
			if (slot.state === "done") {
				badge = tick();
				badge.position.set(0.86, 0.72, 0.5);
				badge.rotation.set(0, -0.2, 0.1);
				holder.add(badge);
			}
			const ped = pedestal();
			scene.add(holder, ped);
			return { holder, object, ped, seatY: seat.y, seatS: seat.s, lift: 0, grow: 1, raise: 0, spin: 0, badge };
		});
		slotsKey = state.slots.map((s) => `${s.equipment}:${s.state}`).join("|");
		layout();
		startPops();
	};

	/** Start the tick pop for any slot that asks for it and has not popped yet (once per arrival, not once per build). */
	const startPops = () => {
		for (const i of claimPops(state.slots, spent)) {
			const p = pieces[i];
			// Half a second in, so the scene has faded in before the tick pops. Without motion there is no pop.
			if (p?.badge && !opts.still) p.popAt = performance.now() / 1000 + 0.5;
		}
	};

	/** Move every piece toward where the state says it should be; k=1 jumps there. */
	const pose = (t: number, dt: number, k: number) => {
		pieces.forEach((p, i) => {
			const selected = i === state.selected;
			const hovered = i === state.hovered;
			p.raise = ease(p.raise, selected ? 1 : 0, k);
			p.lift = ease(p.lift, (selected ? 0.62 : 0) + (hovered ? 0.16 : 0), k);
			p.grow = ease(p.grow, (selected ? 1.2 : 1) * (hovered ? 1.06 : 1), k);
			// Under the pointer a piece turns; let go and it settles facing front again.
			if (hovered && !opts.still) p.spin += dt * 1.5;
			else p.spin = ease(p.spin, Math.round(p.spin / (Math.PI * 2)) * Math.PI * 2, Math.min(1, k * 1.4));
			const fit = (p.holder.userData.fit as number | undefined) ?? 1;
			const bob = opts.still ? 0 : Math.sin(t * 1.3 + i * 1.7) * (selected ? 0.07 : 0.035);
			p.holder.position.y = (p.seatY + p.lift) * fit + bob;
			p.holder.scale.setScalar(p.seatS * p.grow * fit);
			p.holder.rotation.y = p.spin + (opts.still ? 0 : Math.sin(t * 0.7 + i) * 0.05);
			if (p.badge && p.popAt !== undefined) p.badge.scale.setScalar(Math.max(0.001, easeOutBack(Math.max(0, Math.min(1, (t - p.popAt) / 0.7)))));
			p.ped.scale.set((1 + 0.16 * p.raise) * fit, (1 + 1.3 * p.raise) * fit, (1 + 0.16 * p.raise) * fit);
			p.ped.position.y = (0.13 + 0.17 * p.raise) * fit;
			(p.ped.material as THREE.MeshStandardMaterial).color.copy(BONE).lerp(TINT, p.raise);
		});
		drift.lerp(driftTo, Math.min(1, k * 0.6));
		aim();
	};

	let frame = 0;
	let last = performance.now();
	let visible = true;
	let disposed = false;
	const draw = (now: number) => {
		frame = 0;
		if (disposed) return;
		const dt = Math.min(0.05, (now - last) / 1000);
		last = now;
		pose(now / 1000, dt, opts.still ? 1 : 1 - Math.exp(-dt * 9));
		renderer.render(scene, camera);
		if (!opts.still && visible && !document.hidden) frame = requestAnimationFrame(draw);
	};
	const wake = () => {
		if (!frame && !disposed) {
			last = performance.now();
			frame = requestAnimationFrame(draw);
		}
	};

	const onPointer = (e: PointerEvent) => {
		if (opts.still) return;
		const box = canvas.getBoundingClientRect();
		const nx = Math.max(-1, Math.min(1, (e.clientX - (box.left + box.width / 2)) / (window.innerWidth / 2)));
		const ny = Math.max(-1, Math.min(1, (e.clientY - (box.top + box.height / 2)) / (window.innerHeight / 2)));
		driftTo.set(nx * 0.55, -ny * 0.28);
	};
	const onLost = (e: Event) => {
		e.preventDefault();
		opts.onLost();
	};
	const resize = new ResizeObserver(() => {
		layout();
		wake();
	});
	const seen = new IntersectionObserver((entries) => {
		visible = entries.some((x) => x.isIntersecting);
		if (visible) wake();
	});
	const onVisibility = () => {
		if (!document.hidden) wake();
	};

	build();
	pose(0, 0, 1);
	resize.observe(canvas);
	seen.observe(canvas);
	window.addEventListener("pointermove", onPointer, { passive: true });
	document.addEventListener("visibilitychange", onVisibility);
	canvas.addEventListener("webglcontextlost", onLost);
	wake();

	return {
		set(next) {
			state = next;
			if (next.slots.map((s) => `${s.equipment}:${s.state}`).join("|") !== slotsKey) {
				build();
				pose(performance.now() / 1000, 0, 1);
			} else {
				startPops();
			}
			wake();
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			if (frame) cancelAnimationFrame(frame);
			resize.disconnect();
			seen.disconnect();
			window.removeEventListener("pointermove", onPointer);
			document.removeEventListener("visibilitychange", onVisibility);
			canvas.removeEventListener("webglcontextlost", onLost);
			rig.dispose();
			disposeScene(scene);
			renderer.dispose();
			// Released now, not left for the garbage collector: a page that comes and goes would run out of contexts.
			renderer.forceContextLoss();
		},
	};
}
