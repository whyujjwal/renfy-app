import { notFound } from "next/navigation";
import { CoursePage } from "@/components/course-view";
import { courseView, courseViewById } from "@/src/server";
import { D2L_COURSE_ID, localDay } from "@/src/core";

// Re-read on every visit: ticks and sessions change between visits.
export const dynamic = "force-dynamic";

export default async function CourseRoute({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	// D2L explains plainly when its section list can't be read; others 404.
	const view = id === D2L_COURSE_ID ? courseView() : courseViewById(id);
	if (!view) notFound();
	return <CoursePage initial={view} today={localDay(new Date())} />;
}
