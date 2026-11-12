/** Server-sent events from a fetch response body. Yields each `data:` payload parsed as JSON; stops at [DONE]. */
export async function* sseJson(res: Response, signal: AbortSignal): AsyncGenerator<Record<string, unknown>> {
	if (!res.body) return;
	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buf = "";
	const onAbort = () => void reader.cancel().catch(() => {});
	signal.addEventListener("abort", onAbort, { once: true });
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buf += decoder.decode(value, { stream: true });
			let i: number;
			while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
				const block = buf.slice(0, i);
				buf = buf.slice(i).replace(/^\r?\n\r?\n/, "");
				const data = block
					.split(/\r?\n/)
					.filter((l) => l.startsWith("data:"))
					.map((l) => l.slice(5).trimStart())
					.join("\n");
				if (!data) continue;
				if (data === "[DONE]") return;
				try {
					yield JSON.parse(data) as Record<string, unknown>;
				} catch {
					// not JSON: ignore the line
				}
			}
			if (buf.length > 4_000_000) throw new Error("The reply was malformed.");
		}
	} finally {
		signal.removeEventListener("abort", onAbort);
		reader.releaseLock?.();
	}
}

/** Maps a failed HTTP status to a plain sentence. Never includes the response body (it may echo a sign-in). */
export function httpProblem(label: string, status: number): string {
	if (status === 401 || status === 403) return `${label} did not accept the sign-in. Run "renfy-connect login" for it again.`;
	if (status === 429) return `${label} says the usage limit is reached. Try again later.`;
	if (status === 404) return `${label} does not have that model. Choose another.`;
	if (status >= 500) return `${label} had a problem on its side. Try again in a moment.`;
	return `${label} could not answer (status ${status}). Try again.`;
}
