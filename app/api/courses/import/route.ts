/**
 * Import a list as a track (Renfy practice tracks).
 *
 *   POST {title, text, kind: "problem" | "lesson"} → 201 the new track (a course definition),
 *        400 {error} a plain reason: a missing name, no list, a list that is too long, or nothing to import.
 */
import { importTrack } from "@/src/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
	const outcome = importTrack(await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.course, { status: 201, headers: { "Cache-Control": "no-store" } });
}
