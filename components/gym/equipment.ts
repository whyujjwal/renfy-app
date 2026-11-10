/**
 * THE EQUIPMENT (Renfy mind gym): every 3D object, sculpted from primitives in
 * one soft matte material so the set reads as one family.
 *
 * BROWSER ONLY. This file imports three at the top, so it is reached only
 * through dynamic import() from a client effect (the Today rack) or from the
 * image renderer (scripts/render-equipment.mjs). Names and colours that the
 * server needs live in palette.ts.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GYM_HEX, type EquipmentKind, type GymColor } from "./palette.ts";

const hex = (c: GymColor) => new THREE.Color(GYM_HEX[c]);

/** Supporting colours that are not track colours. */
const TONE = {
	cream: 0xfff8ec,
	bone: 0xf1ede4,
	ink: 0x1b1d26,
	steel: 0xb4bcc9,
	pink: 0xff9db0,
	wood: 0xe8b98a,
	white: 0xffffff,
	rule: 0xc3c6d4,
	ghost: 0xc9ccd6,
} as const;

type MatOpts = Partial<THREE.MeshStandardMaterialParameters>;

export function clay(color: THREE.ColorRepresentation, opts: MatOpts = {}): THREE.MeshStandardMaterial {
	return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...opts });
}
const metal = () => clay(TONE.steel, { roughness: 0.32, metalness: 0.7 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
	const m = new THREE.Mesh(geo, mat);
	m.castShadow = true;
	m.receiveShadow = true;
	return m;
}
function box(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
	return mesh(new RoundedBoxGeometry(w, h, d, 6, r), mat);
}
/** A disc with a rounded rim, axis Y, centred on the origin. */
function discGeo(r: number, h: number, b: number, seg = 72): THREE.LatheGeometry {
	const pts = [new THREE.Vector2(0, -h / 2)];
	const n = 10;
	for (let i = 0; i <= n; i++) {
		const a = -Math.PI / 2 + (i / n) * (Math.PI / 2);
		pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, -h / 2 + b + Math.sin(a) * b));
	}
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * (Math.PI / 2);
		pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b));
	}
	pts.push(new THREE.Vector2(0, h / 2));
	return new THREE.LatheGeometry(pts, seg);
}
const disc = (r: number, h: number, b: number, mat: THREE.Material) => mesh(discGeo(r, h, b), mat);

/** Practice: a steel bar with two pairs of plates. */
function dumbbell(): THREE.Group {
	const g = new THREE.Group();
	const bar = mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 32), metal());
	bar.rotation.z = Math.PI / 2;
	g.add(bar);
	const grip = mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.86, 32), clay(TONE.ink, { roughness: 0.85 }));
	grip.rotation.z = Math.PI / 2;
	g.add(grip);
	for (const s of [-1, 1]) {
		const big = disc(0.62, 0.3, 0.1, clay(hex("coral")));
		big.rotation.z = Math.PI / 2;
		big.position.x = s * 0.72;
		g.add(big);
		const small = disc(0.47, 0.24, 0.09, clay(hex("sun")));
		small.rotation.z = Math.PI / 2;
		small.position.x = s * 1.0;
		g.add(small);
		const cap = disc(0.17, 0.1, 0.04, metal());
		cap.rotation.z = Math.PI / 2;
		cap.position.x = s * 1.17;
		g.add(cap);
	}
	return g;
}

/** A lesson: the book lying open, lines of text on its pages, a ribbon. */
function book(color: GymColor): THREE.Group {
	const g = new THREE.Group();
	const coverMat = clay(hex(color));
	const pageMat = clay(TONE.cream, { roughness: 0.85 });
	const curve = new THREE.CubicBezierCurve(new THREE.Vector2(0, 0), new THREE.Vector2(0.1, 0.34), new THREE.Vector2(0.5, 0.36), new THREE.Vector2(1.3, 0.1));
	const a = curve.getPoint(0.58);
	const b = curve.getPoint(0.9);
	const slope = Math.atan2(b.y - a.y, b.x - a.x);
	const mid = curve.getPoint(0.75);
	for (const s of [-1, 1]) {
		const half = new THREE.Group();
		const cover = box(1.4, 0.08, 1.96, 0.035, coverMat);
		cover.position.set(s * 0.7, 0, 0);
		half.add(cover);
		const sh = new THREE.Shape();
		sh.moveTo(0, 0);
		sh.bezierCurveTo(0.1 * s, 0.34, 0.5 * s, 0.36, 1.3 * s, 0.1);
		sh.lineTo(1.3 * s, 0);
		sh.lineTo(0, 0);
		const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.78, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 28 });
		geo.translate(0, 0.04, -0.89);
		half.add(mesh(geo, pageMat));
		for (let i = 0; i < 6; i++) {
			const w = i === 5 ? 0.3 : 0.56;
			const line = box(w, 0.012, 0.05, 0.006, clay(TONE.rule, { roughness: 0.9 }));
			line.position.set(s * (mid.x - (0.56 - w) / 2), mid.y + 0.056 + ((0.56 - w) / 2) * Math.tan(-slope), -0.62 + i * 0.24);
			line.rotation.z = s * slope;
			half.add(line);
		}
		half.rotation.z = s * 0.05;
		g.add(half);
	}
	const spine = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.96, 20), coverMat);
	spine.rotation.x = Math.PI / 2;
	spine.position.y = -0.015;
	g.add(spine);
	const ribbon = box(0.11, 0.014, 0.7, 0.006, clay(hex("coral")));
	ribbon.position.set(0.05, 0.06, 1.12);
	ribbon.rotation.x = 0.16;
	g.add(ribbon);
	return g;
}

/** A reading track: a closed book standing up, with a label on its cover. */
function bookClosed(color: GymColor): THREE.Group {
	const g = new THREE.Group();
	const mat = clay(hex(color));
	g.add(box(1.22, 1.66, 0.075, 0.035, mat));
	const back = box(1.22, 1.66, 0.075, 0.035, mat);
	back.position.z = -0.36;
	g.add(back);
	const spine = box(0.085, 1.66, 0.435, 0.035, mat);
	spine.position.set(-0.57, 0, -0.18);
	g.add(spine);
	const pages = box(1.12, 1.56, 0.3, 0.02, clay(TONE.cream, { roughness: 0.85 }));
	pages.position.set(0.03, 0, -0.18);
	g.add(pages);
	const label = box(0.74, 0.34, 0.02, 0.03, clay(TONE.cream, { roughness: 0.85 }));
	label.position.set(0.02, 0.36, 0.04);
	g.add(label);
	[0.5, 0.3].forEach((w, i) => {
		const l = box(w, 0.055, 0.02, 0.012, clay(TONE.rule, { roughness: 0.9 }));
		l.position.set(0.02 - (0.5 - w) / 2, 0.42 - i * 0.12, 0.052);
		g.add(l);
	});
	const ribbon = box(0.1, 0.5, 0.014, 0.006, clay(hex(color === "coral" ? "sun" : "coral")));
	ribbon.position.set(0.3, -0.98, -0.18);
	g.add(ribbon);
	return g;
}

/** The warm-up: three flashcards fanned out. */
function cards(): THREE.Group {
	const fan = new THREE.Group();
	const cols: THREE.ColorRepresentation[] = [hex("sun"), hex("mint"), TONE.white];
	cols.forEach((col, i) => {
		const pivot = new THREE.Group();
		const card = box(1.34, 0.9, 0.055, 0.05, clay(col, { roughness: 0.75 }));
		card.position.y = 0.45;
		pivot.add(card);
		if (i === 2) {
			const dot = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 40), clay(hex("cobalt")));
			dot.rotation.x = Math.PI / 2;
			dot.position.set(-0.4, 0.62, 0.034);
			pivot.add(dot);
			const lines: [number, number, number][] = [
				[0.56, 0.12, 0.62],
				[0.84, -0.14, 0.36],
				[0.5, -0.31, 0.2],
			];
			for (const [w, x, y] of lines) {
				const l = box(w, 0.07, 0.02, 0.01, clay(0xd5d8e2, { roughness: 0.9 }));
				l.position.set(x, y, 0.034);
				pivot.add(l);
			}
		}
		pivot.rotation.z = (1 - i) * 0.2;
		pivot.position.set((i - 1) * 0.1, 0, i * 0.075);
		fan.add(pivot);
	});
	fan.rotation.x = -0.22;
	fan.position.y = -0.45;
	const g = new THREE.Group();
	g.add(fan);
	return g;
}

/** A day studied: a kettlebell. The ghost is a day not studied yet. */
function kettlebell(color: GymColor, ghost: boolean): THREE.Group {
	const g = new THREE.Group();
	const mat = ghost ? clay(TONE.ghost, { transparent: true, opacity: 0.34, roughness: 0.9 }) : clay(hex(color));
	const pts = [new THREE.Vector2(0, -0.52), new THREE.Vector2(0.3, -0.52)];
	for (let i = 0; i <= 28; i++) {
		const t = -0.98 + (i / 28) * (Math.PI / 2 + 0.98);
		pts.push(new THREE.Vector2(Math.cos(t) * 0.62, 0.02 + Math.sin(t) * 0.6));
	}
	g.add(mesh(new THREE.LatheGeometry(pts, 64), mat));
	const handle = mesh(new THREE.TorusGeometry(0.31, 0.09, 20, 48, Math.PI), mat);
	handle.position.y = 0.5;
	g.add(handle);
	for (const s of [-1, 1]) {
		const post = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 20), mat);
		post.position.set(s * 0.31, 0.44, 0);
		g.add(post);
	}
	return g;
}

/** A problem: a twisty puzzle caught mid-turn. */
function cube(): THREE.Group {
	const g = new THREE.Group();
	const s = 0.44;
	const gap = 0.035;
	const cols: GymColor[] = ["cobalt", "coral", "sun", "mint"];
	for (let y = -1; y <= 1; y++) {
		const layer = new THREE.Group();
		for (let x = -1; x <= 1; x++) {
			for (let z = -1; z <= 1; z++) {
				const b = box(s, s, s, 0.075, clay(hex(cols[(x * 2 + y * 3 + z + 12) % 4]!)));
				b.position.set(x * (s + gap), 0, z * (s + gap));
				layer.add(b);
			}
		}
		layer.position.y = y * (s + gap);
		if (y === 1) layer.rotation.y = 0.55;
		g.add(layer);
	}
	return g;
}

/** Logging and notes: a pencil. */
function pencil(): THREE.Group {
	const g = new THREE.Group();
	g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.9, 6), clay(hex("sun"))));
	const ferrule = mesh(new THREE.CylinderGeometry(0.176, 0.176, 0.22, 28), metal());
	ferrule.position.y = 1.06;
	g.add(ferrule);
	const eraser = disc(0.165, 0.28, 0.07, clay(TONE.pink));
	eraser.position.y = 1.3;
	g.add(eraser);
	const wood = mesh(new THREE.CylinderGeometry(0.05, 0.17, 0.4, 28), clay(TONE.wood, { roughness: 0.8 }));
	wood.position.y = -1.15;
	g.add(wood);
	const tip = mesh(new THREE.ConeGeometry(0.052, 0.14, 28), clay(TONE.ink));
	tip.rotation.x = Math.PI;
	tip.position.y = -1.42;
	g.add(tip);
	return g;
}

/** The knowledge graph: a small molecule of linked ideas. */
function molecule(): THREE.Group {
	const g = new THREE.Group();
	const nodes: [number, number, number, number, GymColor][] = [
		[0, 0, 0, 0.42, "cobalt"],
		[0.95, 0.5, 0.1, 0.3, "coral"],
		[-0.85, 0.6, -0.2, 0.27, "sun"],
		[-0.5, -0.8, 0.3, 0.3, "mint"],
		[0.7, -0.75, -0.3, 0.24, "violet"],
		[1.55, 1.1, -0.1, 0.18, "sun"],
	];
	const links: [number, number][] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]];
	for (const [x, y, z, r, c] of nodes) {
		const s = mesh(new THREE.SphereGeometry(r, 40, 28), clay(hex(c)));
		s.position.set(x, y, z);
		g.add(s);
	}
	for (const [i, j] of links) {
		const p = new THREE.Vector3(nodes[i]![0], nodes[i]![1], nodes[i]![2]);
		const q = new THREE.Vector3(nodes[j]![0], nodes[j]![1], nodes[j]![2]);
		const rod = mesh(new THREE.CylinderGeometry(0.055, 0.055, p.distanceTo(q), 16), clay(TONE.bone, { roughness: 0.5 }));
		rod.position.copy(p).add(q).multiplyScalar(0.5);
		rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
		g.add(rod);
	}
	return g;
}

/** Takeaways: a notebook with an elastic band. */
function notebook(): THREE.Group {
	const g = new THREE.Group();
	g.add(box(1.3, 1.75, 0.1, 0.05, clay(hex("violet"))));
	const pages = box(1.2, 1.66, 0.14, 0.03, clay(TONE.cream, { roughness: 0.85 }));
	pages.position.set(0.03, 0, -0.1);
	g.add(pages);
	const back = box(1.3, 1.75, 0.06, 0.03, clay(hex("violet")));
	back.position.z = -0.2;
	g.add(back);
	const band = box(0.1, 1.77, 0.34, 0.02, clay(TONE.ink, { roughness: 0.8 }));
	band.position.set(0.4, 0, -0.08);
	g.add(band);
	const label = box(0.62, 0.3, 0.02, 0.02, clay(TONE.cream, { roughness: 0.85 }));
	label.position.set(-0.12, 0.38, 0.055);
	g.add(label);
	return g;
}

/** Time and pace: a stopwatch. */
function stopwatch(): THREE.Group {
	const g = new THREE.Group();
	const body = disc(0.8, 0.32, 0.13, clay(hex("cobalt")));
	body.rotation.x = Math.PI / 2;
	g.add(body);
	const face = disc(0.64, 0.05, 0.02, clay(TONE.cream, { roughness: 0.8 }));
	face.rotation.x = Math.PI / 2;
	face.position.z = 0.16;
	g.add(face);
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2;
		const tick = box(0.04, i % 3 === 0 ? 0.13 : 0.07, 0.02, 0.008, clay(TONE.ink));
		tick.position.set(Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0.19);
		tick.rotation.z = -a;
		g.add(tick);
	}
	const hand = box(0.055, 0.46, 0.03, 0.012, clay(hex("coral")));
	hand.position.set(0.1, 0.17, 0.2);
	hand.rotation.z = -0.52;
	g.add(hand);
	const hub = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 24), clay(TONE.ink));
	hub.rotation.x = Math.PI / 2;
	hub.position.z = 0.21;
	g.add(hub);
	const stemTop = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 24), metal());
	stemTop.position.y = 0.88;
	g.add(stemTop);
	const crown = disc(0.18, 0.14, 0.05, clay(hex("sun")));
	crown.position.y = 1.04;
	g.add(crown);
	const side = disc(0.1, 0.16, 0.04, clay(hex("coral")));
	side.position.set(0.62, 0.66, 0);
	side.rotation.z = -0.76;
	g.add(side);
	return g;
}

/** Where the logo's eye sits, in the logo's own space (RenfyLogo needs it). */
export const LOGO_EYE = { x: -0.2, y: 0.63, z: 0.12, r: 0.4 } as const;

/**
 * The Renfy mark: a one-eyed letter R that lifts. The stem is a post, the bowl
 * is a ring with an eye looking out of it, and the leg is a loaded dumbbell.
 * `pupil: false` leaves the eye blank so the app can draw a pupil that moves.
 */
function logo(pupil: boolean): THREE.Group {
	const g = new THREE.Group();
	const stem = box(0.62, 2.5, 0.62, 0.29, clay(hex("cobalt")));
	stem.position.set(-0.62, 0, 0);
	g.add(stem);
	const bowl = mesh(new THREE.TorusGeometry(0.62, 0.29, 32, 72, Math.PI), clay(hex("coral")));
	bowl.rotation.z = -Math.PI / 2;
	bowl.position.set(-0.5, 0.63, 0);
	g.add(bowl);
	const eye = mesh(new THREE.SphereGeometry(LOGO_EYE.r, 48, 32), clay(TONE.white, { roughness: 0.3 }));
	eye.position.set(LOGO_EYE.x, LOGO_EYE.y, LOGO_EYE.z);
	g.add(eye);
	if (pupil) {
		const dir = new THREE.Vector3(0.34, -0.06, 1).normalize();
		const p = mesh(new THREE.SphereGeometry(0.2, 40, 28), clay(TONE.ink, { roughness: 0.2 }));
		p.scale.set(1, 1, 0.42);
		p.position.copy(eye.position).addScaledVector(dir, 0.36);
		p.lookAt(eye.position.clone().addScaledVector(dir, 4));
		g.add(p);
		const glint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
		glint.position.copy(eye.position).addScaledVector(new THREE.Vector3(0.14, 0.18, 1).normalize(), 0.44);
		g.add(glint);
	}
	const leg = new THREE.Group();
	leg.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.5, 28), clay(TONE.ink, { roughness: 0.8 })));
	const big = disc(0.5, 0.26, 0.09, clay(hex("sun")));
	big.position.y = -0.48;
	leg.add(big);
	const small = disc(0.37, 0.2, 0.08, clay(hex("mint")));
	small.position.y = -0.72;
	leg.add(small);
	const cap = disc(0.2, 0.1, 0.04, metal());
	cap.position.y = -0.87;
	leg.add(cap);
	leg.rotation.z = 0.74;
	leg.position.set(0.18, -0.62, 0);
	g.add(leg);
	return g;
}

/** A pedestal for the rack. */
export function pedestal(color: THREE.ColorRepresentation = TONE.bone): THREE.Mesh {
	return disc(1.05, 0.26, 0.09, clay(color, { roughness: 0.8 }));
}

/** The small tick that floats beside finished equipment. */
export function tick(): THREE.Group {
	const g = new THREE.Group();
	const d = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 48), clay(hex("mint")));
	d.rotation.x = Math.PI / 2;
	g.add(d);
	const white = clay(TONE.white);
	const a = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.2, 0.04), white);
	a.position.set(-0.085, -0.035, 0.05);
	a.rotation.z = 0.78;
	g.add(a);
	const b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.34, 0.04), white);
	b.position.set(0.055, 0.015, 0.05);
	b.rotation.z = -0.62;
	g.add(b);
	return g;
}

/** How each object is turned when it is shown on its own. */
export const POSE: Record<EquipmentKind, [number, number, number]> = {
	book: [0.72, -0.42, 0.08],
	bookClosed: [-0.08, -0.6, 0.07],
	cards: [0, 0.3, 0],
	dumbbell: [0.12, -0.55, 0.42],
	kettlebell: [0, -0.35, 0],
	cube: [0.5, 0.62, 0],
	pencil: [0.25, 0.4, -0.62],
	molecule: [0.15, -0.3, 0],
	notebook: [-0.15, -0.5, 0.12],
	stopwatch: [-0.12, -0.42, 0.1],
	logo: [0.04, -0.3, 0],
};

export interface BuildOptions {
	color?: GymColor;
	ghost?: boolean;
	/** The logo only: false leaves the eye blank. */
	pupil?: boolean;
}

/** Build one piece of equipment, unposed, centred roughly on the origin. */
export function buildEquipment(kind: EquipmentKind, opts: BuildOptions = {}): THREE.Group {
	switch (kind) {
		case "book":
			return book(opts.color ?? "cobalt");
		case "bookClosed":
			return bookClosed(opts.color ?? "cobalt");
		case "cards":
			return cards();
		case "dumbbell":
			return dumbbell();
		case "kettlebell":
			return kettlebell(opts.color ?? "cobalt", opts.ghost ?? false);
		case "cube":
			return cube();
		case "pencil":
			return pencil();
		case "molecule":
			return molecule();
		case "notebook":
			return notebook();
		case "stopwatch":
			return stopwatch();
		case "logo":
			return logo(opts.pupil ?? true);
	}
}

/** Free everything a scene holds (geometries and materials). */
export function disposeScene(scene: THREE.Object3D): void {
	scene.traverse((o) => {
		const m = o as THREE.Mesh;
		m.geometry?.dispose();
		const mat = m.material;
		if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
		else mat?.dispose();
	});
}
