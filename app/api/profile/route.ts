/** Profile (Renfy): GET → 200 the learner's own profile view, their settings and whether this is hosted Renfy. */
import { profileView } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	return Response.json(profileView(), { headers: { "Cache-Control": "no-store" } });
}
