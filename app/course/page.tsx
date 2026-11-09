import { CoursePage } from "@/components/course-view";
import { courseView } from "@/src/server";
import { localDay } from "@/src/core";

// Re-read on every visit: ticks and sessions change between visits.
export const dynamic = "force-dynamic";

export default function CourseRoute() {
	return <CoursePage initial={courseView()} today={localDay(new Date())} />;
}
