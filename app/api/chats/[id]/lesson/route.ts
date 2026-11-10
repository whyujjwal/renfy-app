/**
 * The lesson link of one session (Renfy mind gym).
 *
 *   GET → 200 { link: LessonLink | null }
 *
 * The link names the track and section the session belongs to, where it sits
 * in today's workout and what comes next. It is null for a session that
 * belongs to no section, and for an id that is no session at all.
 */
import { lessonLinkFor } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
	const { id } = await ctx.params;
	return Response.json({ link: lessonLinkFor(id) }, { headers: NO_STORE });
}
