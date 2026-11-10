"use client";

import { useEffect, useState } from "react";
import type { PublicBudget } from "@/src/core/budget";

/** The person's monthly tutoring, from /api/platform. Null on the desktop app, or until it answers. */
export function useBudget(): PublicBudget | null {
	const [budget, setBudget] = useState<PublicBudget | null>(null);
	useEffect(() => {
		let live = true;
		fetch("/api/platform")
			.then((r) => (r.ok ? r.json() : null))
			.then((info: { budget?: PublicBudget } | null) => {
				if (live && info?.budget) setBudget(info.budget);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, []);
	return budget;
}
