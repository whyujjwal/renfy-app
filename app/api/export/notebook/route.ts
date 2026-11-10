/** Download the notebook (Renfy): GET → every takeaway as one Markdown file, grouped by track. */
import { notebookDownload } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	const { name, text } = notebookDownload();
	return new Response(text, {
		headers: {
			"Content-Type": "text/markdown; charset=utf-8",
			"Content-Disposition": `attachment; filename="${name}"`,
			"Cache-Control": "no-store",
		},
	});
}
