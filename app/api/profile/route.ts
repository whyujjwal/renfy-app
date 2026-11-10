/** Profile (Renfy): PUT → 200 { settings } or 400 { error }. GET → 200 the learner's own profile view, their settings and whether this is hosted Renfy. */
import { profileView, saveProfileSettings } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	return Response.json(profileView(), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request) {
	const body = await req.json().catch(() => null);
	const r = saveProfileSettings(body);
	if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
	return Response.json({ settings: r.settings }, { headers: { "Cache-Control": "no-store" } });
}
