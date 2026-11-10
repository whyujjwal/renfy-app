/** Download a backup (Renfy): GET → one JSON file of the learner's own data, never keys or sign-in files. */
import { backupFileName, backupStream } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	const now = new Date();
	return new Response(backupStream(undefined, now), {
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Content-Disposition": `attachment; filename="${backupFileName(now)}"`,
			"Cache-Control": "no-store",
		},
	});
}
