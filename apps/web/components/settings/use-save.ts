"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useMutate } from "@renfy/client/react";
import type { UpdateSettingsBody } from "@renfy/core/contract";
import { errorText } from "./helpers";

/** Save study, appearance or name settings; says "Saved." for a moment, or what went wrong. */
export function useSaveSettings() {
	const mutation = useMutation(useMutate("updateSettings", { invalidates: ["me"] }));
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

	const save = useCallback(
		async (body: UpdateSettingsBody): Promise<boolean> => {
			setError(null);
			try {
				await mutation.mutateAsync({ body });
				setSaved(true);
				if (timer.current) clearTimeout(timer.current);
				timer.current = setTimeout(() => setSaved(false), 2500);
				return true;
			} catch (e) {
				setSaved(false);
				setError(errorText(e, "That did not save. Please try again."));
				return false;
			}
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[mutation.mutateAsync],
	);
	return { save, saved, error, busy: mutation.isPending };
}
