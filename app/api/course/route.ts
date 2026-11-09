/**
 * The D2L course (personal "learning" branch).
 *
 *   GET → 200 CourseView: chapters, done ticks, each section's sessions, what's next.
 *   PUT {sectionId, done?: boolean, chatId?: string} → 200 the updated CourseView,
 *       400 a malformed body, 404 an unknown section or session.
 */
import { courseView, updateCourse } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	return Response.json(courseView(), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request) {
	const outcome = updateCourse(await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.view, { headers: { "Cache-Control": "no-store" } });
}
