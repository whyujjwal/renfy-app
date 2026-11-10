/**
 * The week in review (Renfy).
 *
 *   GET ?of=YYYY-MM-DD → 200 the WeekReview for the Monday-to-Sunday week holding that day (this week when missing)
 *   PUT {of?, reflection} → 200 {weekStart, reflection}; empty text clears it; 400 {error}
 */
import { saveWeekReflection, weekReview } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
	const of = new URL(req.url).searchParams.get("of");
	if (of !== null && !DAY.test(of)) return Response.json({ error: "of must be a day like 2026-11-09." }, { status: 400 });
	return Response.json(weekReview(of), { headers: NO_STORE });
}

export async function PUT(req: Request) {
	const body = (await req.json().catch(() => null)) as { of?: unknown; reflection?: unknown } | null;
	if (!body || typeof body !== "object" || typeof body.reflection !== "string") return Response.json({ error: "Send the reflection as text." }, { status: 400 });
	if (body.of !== undefined && (typeof body.of !== "string" || !DAY.test(body.of))) return Response.json({ error: "of must be a day like 2026-11-09." }, { status: 400 });
	return Response.json(saveWeekReflection(body.of as string | undefined, body.reflection), { headers: NO_STORE });
}
