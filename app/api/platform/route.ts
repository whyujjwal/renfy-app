import { platformInfo } from "@/src/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Where Renfy runs, what that allows, and whether work is in flight. */
export function GET() {
	return Response.json(platformInfo(), { headers: { "Cache-Control": "no-store" } });
}
