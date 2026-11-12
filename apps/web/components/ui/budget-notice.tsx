import Link from "next/link";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { Card } from "./card";
import { cn } from "@/lib/cn";

const links = [
	{ href: "/recall", label: "Recall" },
	{ href: "/notebook", label: "Notebook" },
	{ href: "/progress", label: "Progress" },
	{ href: "/tracks", label: "Tracks" },
];

/** The calm "tutoring is paused" card. Shown instead of an error when the budget is used. */
export function BudgetNotice({ notice, className }: { notice: Notice; className?: string }) {
	return (
		<Card className={cn("space-y-3", className)} role="status">
			<h2 className="text-xl">{notice.title}</h2>
			<p className="text-base text-muted-foreground">{notice.body}</p>
			<p className="text-base">A good use of today: go back over your takeaways. Recalling them is practice too, and needs no tutor.</p>
			<nav aria-label="What still works" className="flex flex-wrap gap-x-5 gap-y-1 text-base">
				{links.map((l) => (
					<Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center font-medium text-primary underline-offset-4 hover:underline">
						{l.label}
					</Link>
				))}
			</nav>
			{notice.ask ? <p className="text-base text-muted-foreground">{notice.ask}</p> : null}
		</Card>
	);
}
