import { NotebookPage } from "@/components/notebook-view";
import { notebookView, profileSettings } from "@/src/server";

// Re-read on every visit: takeaways are written between visits.
export const dynamic = "force-dynamic";

export default function NotebookRoute() {
	return <NotebookPage initial={notebookView()} sharedTakeaways={profileSettings().sharedTakeaways} />;
}
