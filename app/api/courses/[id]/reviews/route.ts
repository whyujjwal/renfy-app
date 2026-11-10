/**
 * Finish a spaced review (Renfy).
 *
 *   POST {sectionId, chatId} → 200 {verdict, note, view}; verdict is null when
 *   the review closed without a result. 400 bad body, 404 unknown track, section or review.
 */
import { finishReview } from "@/src/server";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
	const outcome = await finishReview((await params).id, await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json({ verdict: outcome.verdict, note: outcome.note, view: outcome.view }, { headers: { "Cache-Control": "no-store" } });
}
