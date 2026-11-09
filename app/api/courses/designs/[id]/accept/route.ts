/**
 * Start a designed course (Renfy).
 *
 *   POST → 201 the saved course; 404 no such design; 409 the plan isn't ready
 *   or was already started.
 */
import { acceptDesign, DesignError } from "@/src/server";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
	try {
		const course = acceptDesign((await params).id);
		return Response.json(course, { status: 201, headers: { "Cache-Control": "no-store" } });
	} catch (err) {
		if (err instanceof DesignError) return Response.json({ error: err.message }, { status: err.status });
		throw err;
	}
}
