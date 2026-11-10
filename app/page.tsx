import { TodayPage } from "@/components/today-view";
import { todayView, welcomeData } from "@/src/server";

// LAMPLIGHT (redesign, learning fork): "/" is Today — continue, up next,
// reviews, streak. The knowledge graph moved to /graph. Re-read per visit.
export const dynamic = "force-dynamic";

export default function TodayRoute() {
	return <TodayPage initial={todayView()} welcome={welcomeData()} />;
}
