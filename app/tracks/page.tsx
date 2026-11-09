import { CoursesPage } from "@/components/courses-view";
import { courseSummaries, libraryToAdd } from "@/src/server";

// Re-read on every visit: ticks and sessions change between visits.
export const dynamic = "force-dynamic";

export default function CoursesRoute() {
	return <CoursesPage initial={{ courses: courseSummaries(), library: libraryToAdd() }} />;
}
