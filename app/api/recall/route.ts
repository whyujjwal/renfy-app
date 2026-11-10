/**
 * Recall (Renfy): the two-minute memory drill on the takeaways a learner wrote.
 *
 *   GET  → 200 {cards, due, total, nextDue, today}
 *   POST {key, answer: "had" | "not-yet"} → 200 the same view after the answer
 *   POST {finished: n} → 200 the same view, after counting the drill as two
 *        minutes of study today
 *   400 a malformed body, 404 a takeaway that is gone.
 */
import { answerRecall, finishRecall, recallView } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
	return Response.json(recallView(), { headers: NO_STORE });
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	const finished = typeof body === "object" && body !== null ? (body as Record<string, unknown>).finished : undefined;
	const outcome = finished !== undefined ? finishRecall(finished) : answerRecall(body);
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.view, { headers: NO_STORE });
}
