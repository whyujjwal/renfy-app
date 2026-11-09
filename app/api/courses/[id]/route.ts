/**
 * One course (Renfy).
 *
 *   GET    → 200 CourseView, 404 no such course
 *   PUT    {sectionId, done?, chatId?, reviewChatId?, practiceChatId?, takeaway?} → 200 the updated CourseView
 *   PATCH  {title?, archived?} → 200 the course definition
 *   DELETE → 204; the D2L book course can't be removed (400)
 */
import { courseViewById, editCourse, removeCourse, updateCourseById } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
	const view = courseViewById((await params).id);
	if (!view) return Response.json({ error: "No such track" }, { status: 404 });
	return Response.json(view, { headers: NO_STORE });
}

export async function PUT(req: Request, { params }: Params) {
	const outcome = updateCourseById((await params).id, await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.view, { headers: NO_STORE });
}

export async function PATCH(req: Request, { params }: Params) {
	const outcome = editCourse((await params).id, await req.json().catch(() => null));
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.course, { headers: NO_STORE });
}

export async function DELETE(_req: Request, { params }: Params) {
	const outcome = removeCourse((await params).id);
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return new Response(null, { status: 204 });
}
