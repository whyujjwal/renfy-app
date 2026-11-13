"use client";

import { useEffect } from "react";
import { Button, LinkButton } from "@/components/ui";
import { Equipment } from "@/components/ui/equipment";

/**
 * A page inside the app that broke. The menu and the sessions list stay where they are, so the learner
 * can go anywhere else; this fills the page area only. The raw error is never shown.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
	useEffect(() => {
		console.error(error);
	}, [error]);
	return (
		<div className="mx-auto flex max-w-md flex-col items-center px-2 py-16 text-center">
			<Equipment kind="cube" size={96} />
			<h1 className="mt-5 text-balance text-[28px] leading-[1.15]">This page ran into a problem</h1>
			<p className="mt-3 text-lg text-muted-foreground">Everything you finished is saved. Try again, and if it keeps happening, come back in a little while.</p>
			<div className="mt-6 flex flex-wrap items-center justify-center gap-3">
				<Button onClick={() => retry()}>Try again</Button>
				<LinkButton href="/tracks" variant="secondary">
					Go to your tracks
				</LinkButton>
			</div>
		</div>
	);
}
