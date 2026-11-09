/**
 * One learning log entry (Renfy learning centre).
 *
 *   PATCH  {what?, kind?, minutes?, trackId?, takeaway?} → 200 the entry, 400 (not JSON, or a bad field) or 404 {error}
 *   DELETE → 204, 404 {error}
 */
import { deleteLogEntry, updateLogEntry } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
	const body: unknown = await req.json().catch(() => undefined);
	if (body === undefined) return Response.json({ error: "Send the changes as JSON." }, { status: 400 });
	const outcome = updateLogEntry((await params).id, body);
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.entry, { headers: NO_STORE });
}

export async function DELETE(_req: Request, { params }: Params) {
	const outcome = deleteLogEntry((await params).id);
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return new Response(null, { status: 204 });
}
