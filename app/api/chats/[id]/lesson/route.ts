/**
 * The lesson link of one session (Renfy mind gym).
 *
 *   GET → 200 { link: LessonLink | null, facts: LessonFacts | null }
 *
 * The link names the track and section the session belongs to, where it sits
 * in today's workout and what comes next. It is null for a session that
 * belongs to no section, and for an id that is no session at all. With
 * ?facts=1 the response also carries `facts` (otherwise null): what the
 * "Set complete" panel adds: the session's estimated minutes, its
 * check questions (answered, right first time), whether this is the learner's
 * first finished section, and when the section is next due for review.
 */
import { lessonLinkWithFacts } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
	const { id } = await ctx.params;
	// The facts read the whole session, so only a caller that asks (the finish panel, with ?facts=1) pays for them.
	const facts = new URL(req.url).searchParams.get("facts") === "1";
	return Response.json(lessonLinkWithFacts(id, { facts }), { headers: NO_STORE });
}
