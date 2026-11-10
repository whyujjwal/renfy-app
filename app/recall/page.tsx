import { RecallPage } from "@/components/recall-view";
import { recallView } from "@/src/server";

// Re-read on every visit: takeaways are written and cards come due between visits.
export const dynamic = "force-dynamic";

export default function RecallRoute() {
	return <RecallPage initial={recallView()} />;
}
