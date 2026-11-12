"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { UpdateWorkspaceBody, WorkspacePrefs } from "@renfy/core/workspace";

/** The learner's saved shortcuts, appearance and dictation language. Undefined until loaded. */
export function useWorkspace(): WorkspacePrefs | undefined {
	return useEndpoint("workspace", {}, { staleTime: 60_000 }).data;
}

/** Save a part of the workspace prefs; says "Saved." for a moment, or what went wrong. */
export function useSaveWorkspace() {
	const mutation = useMutation(useMutate("updateWorkspace", { invalidates: ["workspace"] }));
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
	const save = useCallback(
		async (body: UpdateWorkspaceBody): Promise<boolean> => {
			setError(null);
			try {
				await mutation.mutateAsync({ body });
				setSaved(true);
				if (timer.current) clearTimeout(timer.current);
				timer.current = setTimeout(() => setSaved(false), 2500);
				return true;
			} catch (e) {
				setSaved(false);
				const m = e instanceof Error ? e.message : "";
				setError(m && !/^Request failed/.test(m) ? m : "That did not save. Please try again.");
				return false;
			}
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[mutation.mutateAsync],
	);
	return { save, saved, error, busy: mutation.isPending };
}

export const IS_MAC = () => typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent || "");
