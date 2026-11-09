/**
 * One course design (Renfy).
 *
 *   GET    → 200 the design record (poll it while status is "running"), 404
 *   DELETE → 200 the design record, cancelled when it was running; 404
 */
import { cancelDesign, designById } from "@/src/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
	const design = designById((await params).id);
	if (!design) return Response.json({ error: "No such design" }, { status: 404 });
	return Response.json(design, { headers: NO_STORE });
}

export async function DELETE(_req: Request, { params }: Params) {
	const design = cancelDesign((await params).id);
	if (!design) return Response.json({ error: "No such design" }, { status: 404 });
	return Response.json(design, { headers: NO_STORE });
}
