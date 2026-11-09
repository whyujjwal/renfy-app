import { redirect } from "next/navigation";
import { CourseDesigner } from "@/components/course-designer";
import { isCourseId } from "@/src/core";
import { availableCourses, designById } from "@/src/server";

// Re-read on every visit: ?revise=<id> shows that course's current plan, ?design=<id> resumes a design.
export const dynamic = "force-dynamic";

type Param = string | string[] | undefined;
const first = (v: Param) => (Array.isArray(v) ? v[0] : v);

export default async function NewCourseRoute({ searchParams }: { searchParams: Promise<{ revise?: Param; design?: Param }> }) {
	const params = await searchParams;
	const id = first(params.revise);
	// Only a designed course can have its plan changed; anything else opens the empty form.
	const course = isCourseId(id) ? availableCourses({ includeArchived: true }).find((c) => c.id === id && c.origin === "designed") : undefined;
	const designId = first(params.design);
	const design = designId ? designById(designId) : null;
	// A plan that was already started as a course goes to that course.
	if (design?.status === "accepted" && design.courseId) redirect(`/courses/${encodeURIComponent(design.courseId)}`);
	return <CourseDesigner revise={course ?? null} initialDesign={design} />;
}
