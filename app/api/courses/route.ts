/**
 * Courses (Renfy).
 *
 *   GET  → 200 {courses: CourseSummary[], library: LibraryEntry[] (the ones not added yet)}
 *   POST {libraryId} → 201 the learner's new copy of a ready-made course,
 *        400 a malformed body, 404 no such ready-made course.
 */
import { addLibraryCourse, courseSummaries, libraryToAdd } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
	return Response.json({ courses: courseSummaries(), library: libraryToAdd() }, { headers: NO_STORE });
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	const libraryId = typeof body === "object" && body !== null ? (body as Record<string, unknown>).libraryId : undefined;
	if (typeof libraryId !== "string" || libraryId === "") return Response.json({ error: "libraryId is required" }, { status: 400 });
	const course = addLibraryCourse(libraryId);
	if (!course) return Response.json({ error: "No such ready-made course" }, { status: 404 });
	return Response.json(course, { status: 201, headers: NO_STORE });
}
