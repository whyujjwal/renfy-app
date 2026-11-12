/**
 * The drawing pad, the server's half. The pad itself runs in the learner's browser and sends a PNG with a turn.
 * Here the PNG becomes an image block in the learner's message, so the model reads it through vision, and old
 * drawings stop being replayed once there are more than a few, so a long lesson does not pay for them forever.
 */
import type { TurnImage } from "@renfy/core/plugins";
import type { TutorPlugin } from "./define.ts";
import type { Block, StoredMessage } from "../types.ts";

/** How many drawings the model is shown again on later turns. Older ones become a short note. */
export const DRAWINGS_REPLAYED = 4;
export const DRAWING_NOTE = "The learner attached a drawing.";
const OLD_NOTE = "A drawing the learner attached earlier is not shown again.";

/** The line added in front of drawings so the model knows they came from the learner. It is not the learner's words. */
export function isDrawingNote(text: string): boolean {
	return text === DRAWING_NOTE || /^The learner attached \d+ drawings\.$/.test(text);
}

export function imageBlocks(images: readonly TurnImage[] | undefined): Block[] {
	if (!images?.length) return [];
	return [
		{ type: "text", text: images.length === 1 ? DRAWING_NOTE : `The learner attached ${images.length} drawings.` },
		...images.map((i): Block => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })),
	];
}

/** The messages as the model should see them: only the newest few drawings keep their pixels. */
export function limitImages<T extends { content: unknown }>(messages: readonly T[], keep = DRAWINGS_REPLAYED): T[] {
	let seen = 0;
	const out: T[] = [];
	for (let i = messages.length - 1; i >= 0; i--) {
		const m = messages[i]!;
		if (!Array.isArray(m.content) || !(m.content as Block[]).some((b) => b.type === "image")) {
			out.push(m);
			continue;
		}
		const content = (m.content as Block[]).map((b) => {
			if (b.type !== "image") return b;
			seen++;
			return seen <= keep ? b : ({ type: "text", text: OLD_NOTE } as Block);
		});
		out.push({ ...m, content });
	}
	return out.reverse();
}

/** Ids of the drawings in one stored message: `<messageId>.<block index>`. */
export function drawingIds(m: Pick<StoredMessage, "id" | "role" | "content">): string[] {
	if (m.role !== "user") return [];
	const ids: string[] = [];
	m.content.forEach((b, i) => {
		if (b.type === "image") ids.push(`${m.id}.${i}`);
	});
	return ids;
}

/** The PNG bytes for a drawing id in this chat's messages, or null. */
export function findDrawing(messages: readonly StoredMessage[], drawingId: string): Uint8Array | null {
	const dot = drawingId.lastIndexOf(".");
	if (dot < 1) return null;
	const message = messages.find((m) => m.id === drawingId.slice(0, dot) && m.role === "user");
	const block = message?.content[Number(drawingId.slice(dot + 1))];
	if (!block || block.type !== "image") return null;
	const source = block.source as { type?: string; data?: unknown } | undefined;
	if (source?.type !== "base64" || typeof source.data !== "string") return null;
	return Uint8Array.from(Buffer.from(source.data, "base64"));
}

export const drawingPad: TutorPlugin = {
	id: "drawing-pad",
	prompts: { prober: ["plugins/drawing.md"], teacher: ["plugins/drawing.md"], practitioner: ["plugins/drawing.md"] },
};
