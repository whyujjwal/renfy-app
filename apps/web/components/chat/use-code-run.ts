"use client";

import { useCallback, useState } from "react";
import { useApi } from "@renfy/client/react";
import type { CodeRun } from "@renfy/core/plugins";
import { runInSandbox } from "@/lib/code-sandbox";

/**
 * Runs the tutor's tests on the learner's code, in their own browser. The tests are fetched when they are used, so
 * they are not in the lesson page. `execute` always resolves: a missing test file or a stuck run becomes an error result.
 */
export function useCodeRun(chatId: string, toolUseId: string, runnable: boolean) {
	const api = useApi();
	const [run, setRun] = useState<CodeRun | null>(null);
	const [running, setRunning] = useState(false);
	const execute = useCallback(
		async (code: string): Promise<CodeRun | null> => {
			if (!runnable) return null;
			setRunning(true);
			try {
				let tests: string;
				try {
					tests = (await api.call("codeTests", { params: { id: chatId, toolUseId } })).code;
				} catch {
					const r: CodeRun = { status: "error", summary: "The tests could not be loaded. You can still send your code.", output: "" };
					setRun(r);
					return r;
				}
				const r = await runInSandbox(code, tests);
				setRun(r);
				return r;
			} finally {
				setRunning(false);
			}
		},
		[api, chatId, toolUseId, runnable],
	);
	return { run, running, execute, reset: useCallback(() => setRun(null), []) };
}
