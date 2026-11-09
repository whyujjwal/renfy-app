/** Progress (Renfy learning centre): GET → 200 the ProgressView. */
import { progressView } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	return Response.json(progressView(), { headers: { "Cache-Control": "no-store" } });
}
