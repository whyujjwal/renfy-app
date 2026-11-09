/**
 * Course designs (Renfy): ask the course designer for a plan.
 *
 *   POST {input, reviseCourseId? (a saved course) or reviseDesignId? (a plan not started yet), feedback?} → 202 the design record (running),
 *        400 a bad request, 409 two designs already running,
 *        412 no tutor model or key yet (the message says what to set up).
 */
import { startDesign } from "@/src/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
	const outcome = startDesign(await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.design, { status: 202, headers: { "Cache-Control": "no-store" } });
}
