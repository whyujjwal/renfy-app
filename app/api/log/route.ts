/**
 * The learning log (Renfy learning centre).
 *
 *   GET  ?from=YYYY-MM-DD&to=YYYY-MM-DD → 200 {entries: LogEntry[]} newest first
 *   POST {what, kind?, minutes?, trackId?, takeaway?} → 201 the entry, 400 {error}
 */
import { createLogEntry, listLogEntries } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
	const params = new URL(req.url).searchParams;
	const from = params.get("from") ?? undefined;
	const to = params.get("to") ?? undefined;
	for (const [name, value] of [["from", from], ["to", to]] as const) {
		if (value !== undefined && !DAY.test(value)) return Response.json({ error: `${name} must be a day like 2026-11-09.` }, { status: 400 });
	}
	return Response.json({ entries: listLogEntries({ from, to }) }, { headers: NO_STORE });
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	const outcome = createLogEntry(body);
	if (!outcome.ok) return Response.json({ error: outcome.error }, { status: outcome.status });
	return Response.json(outcome.entry, { status: 201, headers: NO_STORE });
}
