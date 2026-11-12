"use client";

import { useEffect } from "react";
import { DeadEnd } from "@/components/shell/dead-end";
import { Button, LinkButton } from "@/components/ui";

/** A public page that broke. The signed-in app has its own, which keeps the menu: see (app)/error.tsx. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
	useEffect(() => {
		console.error(error);
	}, [error]);
	return (
		<DeadEnd
			title="This page ran into a problem"
			equipment="cube"
			actions={
				<>
					<Button onClick={() => retry()}>Try again</Button>
					<LinkButton href="/" variant="secondary">
						Renfy home
					</LinkButton>
				</>
			}
		>
			Try again. If it keeps happening, come back in a little while.
		</DeadEnd>
	);
}
