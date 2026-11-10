/**
 * THE STAGE (Renfy mind gym): one renderer setup and one light rig for every
 * piece of equipment, live or rendered to an image, so the set is always lit
 * the same way. BROWSER ONLY (imports three): see equipment.ts.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildEquipment, disposeScene, LOGO_EYE, POSE, type BuildOptions } from "./equipment.ts";
import type { EquipmentKind } from "./palette.ts";

export function makeRenderer(canvas: HTMLCanvasElement, width: number, height: number, dpr: number): THREE.WebGLRenderer {
	const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
	r.setPixelRatio(dpr);
	r.setSize(width, height, false);
	r.outputColorSpace = THREE.SRGBColorSpace;
	r.toneMapping = THREE.NoToneMapping;
	r.shadowMap.enabled = true;
	r.shadowMap.type = THREE.PCFSoftShadowMap;
	return r;
}

export interface Rig {
	ground: THREE.Mesh;
	dispose: () => void;
}

/** Soft room light, one key light with a soft shadow, and a floor that only shows the shadow. */
export function lightRig(scene: THREE.Scene, renderer: THREE.WebGLRenderer, opts: { shadow?: number; span?: number } = {}): Rig {
	const span = opts.span ?? 8;
	const pmrem = new THREE.PMREMGenerator(renderer);
	const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
	scene.environment = env.texture;
	scene.environmentIntensity = 0.42;
	const key = new THREE.DirectionalLight(0xffffff, 1.9);
	key.position.set(-4.5, 9, 6.5);
	key.castShadow = true;
	key.shadow.mapSize.set(2048, 2048);
	Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
	key.shadow.radius = 10;
	key.shadow.blurSamples = 18;
	key.shadow.bias = -0.0004;
	key.shadow.normalBias = 0.02;
	scene.add(key);
	scene.add(new THREE.HemisphereLight(0xffffff, 0xe9e9f2, 0.75));
	const rim = new THREE.DirectionalLight(0xe4eaff, 0.6);
	rim.position.set(5, 3, -6);
	scene.add(rim);
	const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: opts.shadow ?? 0.15 }));
	ground.rotation.x = -Math.PI / 2;
	ground.receiveShadow = true;
	scene.add(ground);
	return {
		ground,
		dispose: () => {
			env.dispose();
			pmrem.dispose();
			key.shadow.map?.dispose();
		},
	};
}

export interface SpriteResult {
	url: string;
	/** The logo only: the eye's centre and radius as fractions of the image. */
	eye?: { x: number; y: number; r: number };
}

/** Render one object on its own, framed to fill a square, as an image URL. */
export function renderSprite(
	renderer: THREE.WebGLRenderer,
	kind: EquipmentKind,
	opts: BuildOptions = {},
	px = 320,
	type: "image/webp" | "image/png" = "image/webp",
): SpriteResult {
	renderer.setPixelRatio(1);
	renderer.setSize(px, px, false);
	const scene = new THREE.Scene();
	const rig = lightRig(scene, renderer, { shadow: opts.ghost ? 0.05 : 0.16, span: 4 });
	const o = buildEquipment(kind, opts);
	o.rotation.set(...POSE[kind]);
	const boxed = new THREE.Box3().setFromObject(o);
	const size = boxed.getSize(new THREE.Vector3());
	o.position.sub(boxed.getCenter(new THREE.Vector3()));
	const wrap = new THREE.Group();
	wrap.add(o);
	const half = Math.max(size.x, size.y * 1.04, size.z * 0.7) / 2;
	const lift = size.y / 2 + 0.02;
	wrap.position.y = lift;
	scene.add(wrap);
	const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
	const dist = (half * 1.22) / Math.tan((11 * Math.PI) / 180);
	camera.position.set(0, lift + dist * 0.2, dist);
	camera.lookAt(0, lift - half * 0.1, 0);
	camera.updateMatrixWorld();
	scene.updateMatrixWorld(true);
	renderer.render(scene, camera);
	const result: SpriteResult = { url: renderer.domElement.toDataURL(type, 0.92) };
	if (kind === "logo") {
		const centre = o.localToWorld(new THREE.Vector3(LOGO_EYE.x, LOGO_EYE.y, LOGO_EYE.z));
		const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
		const edge = centre.clone().addScaledVector(right, LOGO_EYE.r);
		const c = centre.clone().project(camera);
		const e = edge.clone().project(camera);
		result.eye = { x: c.x * 0.5 + 0.5, y: -c.y * 0.5 + 0.5, r: Math.abs(e.x - c.x) * 0.5 };
	}
	rig.dispose();
	disposeScene(scene);
	return result;
}
