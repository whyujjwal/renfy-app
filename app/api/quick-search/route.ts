import { quickSearchIndex } from "@/src/server/quick-search";

// Re-read on every open: tracks, ticks and sessions change between visits.
export const dynamic = "force-dynamic";

/** GET /api/quick-search: every page, track, section and session a learner can jump to. */
export async function GET() {
	return Response.json({ items: quickSearchIndex() }, { headers: { "Cache-Control": "no-store" } });
}
