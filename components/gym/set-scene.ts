/**
 * THE SET PIECE, LIVE (Renfy coach): the one piece of equipment a finished
 * set was about (cards, book, cube or dumbbell) on a pedestal. It lifts, a
 * tick pops in beside it, and a burst of small clay shapes in the brand
 * colours flies up and falls away in about a second and a half. Then the
 * piece rests and bobs.
 *
 * BROWSER ONLY (imports three). SetPiece loads this with import() after it
 * has drawn the same piece as a picture with a tick; without WebGL the picture
 * stays. The burst stays inside the canvas (the canvas is its own box above
 * the panel's text), so it never covers the words or the buttons.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { buildEquipment, clay, disposeScene, pedestal, tick } from "./equipment.ts";
import { GYM_COLORS, GYM_HEX, type EquipmentKind } from "./palette.ts";
import { SEAT } from "./rack-scene.ts";
import { lightRig, makeRenderer, type Rig } from "./stage.ts";

export interface SetPieceHandle {
	dispose: () => void;
}

/** Seconds the burst lasts, from the first shape to the last one gone. */
export const BURST_SECONDS = 1.5;
const SHAPES = 24;

const easeOutBack = (x: number) => {
	const c1 = 1.70158;
	const c3 = c1 + 1;
	return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

interface Bit {
	mesh: THREE.Mesh;
	v: THREE.Vector3;
	spin: THREE.Vector3;
	size: number;
}

function makeBits(): { group: THREE.Group; bits: Bit[] } {
	const group = new THREE.Group();
	const geos: THREE.BufferGeometry[] = [
		new THREE.SphereGeometry(0.5, 20, 14),
		new RoundedBoxGeometry(0.8, 0.8, 0.8, 4, 0.16),
		new THREE.TorusGeometry(0.42, 0.16, 12, 28),
		new THREE.ConeGeometry(0.5, 0.9, 20),
		new THREE.CylinderGeometry(0.4, 0.4, 0.3, 24),
	];
	const bits: Bit[] = [];
	for (let i = 0; i < SHAPES; i++) {
		const colour = GYM_HEX[GYM_COLORS[i % GYM_COLORS.length]!];
		const mesh = new THREE.Mesh(geos[i % geos.length]!.clone(), clay(colour));
		mesh.castShadow = true;
		mesh.visible = false;
		group.add(mesh);
		// A fan going up and out, never straight at the camera: it stays in the canvas.
		const side = (i / SHAPES) * Math.PI * 2 + (i % 3) * 0.4;
		const out = 2.2 + (((i * 37) % 17) / 17) * 2.8;
		bits.push({
			mesh,
			v: new THREE.Vector3(Math.cos(side) * out, 3.2 + (((i * 53) % 11) / 11) * 2.6, Math.sin(side) * 0.8),
			spin: new THREE.Vector3(((i * 7) % 5) - 2, ((i * 11) % 5) - 2, ((i * 13) % 5) - 2),
			size: 0.17 + (((i * 29) % 7) / 7) * 0.14,
		});
	}
	for (const g of geos) g.dispose();
	return { group, bits };
}

export function mountSetPiece(canvas: HTMLCanvasElement, opts: { equipment: EquipmentKind; onLost: () => void }): SetPieceHandle {
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	const renderer = makeRenderer(canvas, Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), dpr);
	const scene = new THREE.Scene();
	let rig: Rig | null = null;
	let frame = 0;
	let disposed = false;
	let resize: ResizeObserver | null = null;
	let onVisibility: (() => void) | null = null;
	let onLost: ((e: Event) => void) | null = null;

	/** Free everything, once, from any point: a failed build, closing, or a lost context. The WebGL context is released, not left to the garbage collector. */
	const release = () => {
		if (disposed) return;
		disposed = true;
		if (frame) cancelAnimationFrame(frame);
		resize?.disconnect();
		if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
		if (onLost) canvas.removeEventListener("webglcontextlost", onLost);
		rig?.dispose();
		disposeScene(scene);
		renderer.dispose();
		renderer.forceContextLoss();
	};

	try {
		return build();
	} catch (error) {
		release();
		throw error;
	}

	function build(): SetPieceHandle {
	rig = lightRig(scene, renderer, { shadow: 0.13, span: 7 });
	const camera = new THREE.PerspectiveCamera(24, 2, 0.1, 100);
	camera.position.set(0, 3.1, 11.5);
	camera.lookAt(0, 1.75, 0);

	const seat = SEAT[opts.equipment] ?? { rot: [0, 0, 0] as [number, number, number], y: 1.2, s: 0.9 };
	const object = buildEquipment(opts.equipment);
	object.rotation.set(...seat.rot);
	const holder = new THREE.Group();
	holder.add(object);
	const badge = tick();
	badge.position.set(1.15, 0.95, 0.6);
	badge.rotation.set(0, -0.2, 0.1);
	holder.add(badge);
	const ped = pedestal();
	ped.position.y = 0.13;
	scene.add(holder, ped);
	const { group, bits } = makeBits();
	scene.add(group);

	const restY = seat.y + 0.62;
	const scale = seat.s * 1.28;
	const start = performance.now();

	const draw = (now: number) => {
		frame = 0;
		if (disposed) return;
		const t = (now - start) / 1000;
		// The piece lifts off the pedestal, then settles with a gentle bob.
		const lift = easeOutBack(clamp01(t / 0.6));
		const from = seat.y * 0.7;
		holder.position.y = from + (restY - from) * lift + Math.sin(t * 1.4) * 0.05 * clamp01(t - 0.6);
		holder.scale.setScalar(scale);
		holder.rotation.y = Math.sin(t * 0.7) * 0.06 + (1 - clamp01(t / 0.9)) * 0.5;
		// The tick pops in just after, with an overshoot.
		badge.scale.setScalar(Math.max(0.001, easeOutBack(clamp01((t - 0.35) / 0.45)) * 1.5));
		// The burst: each shape goes up and out, falls, and shrinks away before the end.
		const age = t - 0.4;
		for (const b of bits) {
			const life = age / BURST_SECONDS;
			b.mesh.visible = life > 0 && life < 1;
			if (!b.mesh.visible) continue;
			b.mesh.position.set(b.v.x * age * 0.9, 2.2 + b.v.y * age - 4.6 * age * age, b.v.z * age);
			b.mesh.rotation.set(b.spin.x * age * 2, b.spin.y * age * 2, b.spin.z * age * 2);
			b.mesh.scale.setScalar(b.size * (1 - Math.pow(clamp01((life - 0.6) / 0.4), 2)) * 2.2);
		}
		renderer.render(scene, camera);
		if (!document.hidden) frame = requestAnimationFrame(draw);
	};
	const wake = () => {
		if (!frame && !disposed) frame = requestAnimationFrame(draw);
	};
	const layout = () => {
		const w = Math.max(1, canvas.clientWidth);
		const h = Math.max(1, canvas.clientHeight);
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		wake();
	};
	resize = new ResizeObserver(layout);
	onVisibility = () => {
		if (!document.hidden) wake();
	};
	onLost = (e: Event) => {
		e.preventDefault();
		opts.onLost();
	};
	resize.observe(canvas);
	document.addEventListener("visibilitychange", onVisibility);
	canvas.addEventListener("webglcontextlost", onLost);
	layout();

	return { dispose: release };
	}
}
