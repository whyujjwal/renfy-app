import { parseBudgetRefusal } from "@/src/core";

/** What a refused start throws: the 402 body verbatim when it is the budget notice (so the screen can show the notice), else the plain fallback. */
export async function startFailure(res: Response, fallback: string): Promise<Error> {
	if (res.status === 402) {
		const text = await res.text().catch(() => "");
		if (parseBudgetRefusal(text)) return new Error(text);
	}
	return new Error(fallback);
}
