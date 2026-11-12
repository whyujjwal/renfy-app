import type { Metadata } from "next";
import { DeadEnd } from "@/components/shell/dead-end";
import { LinkButton } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

/** Any address that is not a page. The grey kettlebell is the one the app uses for a day with no training. */
export default function NotFound() {
	return (
		<DeadEnd
			title="This page isn't here"
			equipment="kettlebell-ghost"
			actions={
				<>
					<LinkButton href="/today">Go to Today</LinkButton>
					<LinkButton href="/" variant="secondary">
						Renfy home
					</LinkButton>
				</>
			}
		>
			The address may be mistyped, or the page may have moved.
		</DeadEnd>
	);
}
