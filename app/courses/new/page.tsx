import { CourseDesigner } from "@/components/course-designer";
import { isCourseId } from "@/src/core";
import { availableCourses } from "@/src/server";

// Re-read on every visit: ?revise=<id> shows that course's current plan.
export const dynamic = "force-dynamic";

export default async function NewCourseRoute({ searchParams }: { searchParams: Promise<{ revise?: string | string[] }> }) {
	const { revise } = await searchParams;
	const id = Array.isArray(revise) ? revise[0] : revise;
	// Only a designed course can have its plan changed; anything else opens the empty form.
	const course = isCourseId(id) ? availableCourses({ includeArchived: true }).find((c) => c.id === id && c.origin === "designed") : undefined;
	return <CourseDesigner revise={course ?? null} />;
}
