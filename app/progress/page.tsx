import { ProgressPage } from "@/components/progress-view";
import { progressView } from "@/src/server";

// Re-read on every visit: sessions, ticks and the log change between visits.
export const dynamic = "force-dynamic";

export default function ProgressRoute() {
	return <ProgressPage initial={progressView()} />;
}
