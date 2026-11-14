/** Renfy's pictures as plain data: the web draws them as SVG, the phone with react-native-svg. */
import { DESIGNED_COVERS } from "./covers.ts";
import { generatedCover, hash } from "./generated.ts";
import type { Scene } from "./scene.ts";

export type { Scene, Shape } from "./scene.ts";
export { INK, INKS, PAPERS, type Ink, type Paper } from "./inks.ts";
export { DESIGNED_COVERS } from "./covers.ts";
export { generatedCover } from "./generated.ts";
export { avatarScene } from "./avatar.ts";
export { EQUIPMENT_SCENES, equipmentScene, type EquipmentName } from "./equipment.ts";

/** The tracks that have a designed cover. */
export const DESIGNED_COVER_IDS: readonly string[] = Object.keys(DESIGNED_COVERS);

/** A track's cover: its designed one if it has one, otherwise one generated from its id. */
export function coverFor(id: string): Scene {
	return Object.hasOwn(DESIGNED_COVERS, id) ? DESIGNED_COVERS[id]! : generatedCover(id);
}

/**
 * A key that draws the same cover as `id` and can be shown to anyone: a designed cover's own name,
 * or "~" and a hash of the id, so a learner's own track id is never published.
 */
export function coverKey(id: string): string {
	return Object.hasOwn(DESIGNED_COVERS, id) || id.startsWith("~") ? id : `~${hash(id).toString(36)}`;
}
