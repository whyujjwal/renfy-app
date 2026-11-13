import Link from "next/link";
import type { ReactNode } from "react";
import { Equipment, type EquipmentKind } from "@/components/ui/equipment";
import { Wordmark } from "./logo";

/**
 * A whole screen for when there is no page to show: a wrong address, or a page that broke outside the app.
 * It always says what happened in one sentence and offers a way to carry on.
 */
export function DeadEnd({ title, children, actions, equipment }: { title: string; children: ReactNode; actions: ReactNode; equipment: EquipmentKind }) {
	return (
		<div className="flex min-h-dvh flex-col bg-background px-5 py-6 text-foreground">
			<Link href="/" aria-label="Renfy, home" className="self-start">
				<Wordmark />
			</Link>
			<main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center pb-16 text-center">
				<Equipment kind={equipment} size={112} />
				<h1 className="mt-6 text-balance font-medium text-[32px] leading-[1.1] sm:text-[40px]">{title}</h1>
				<p className="mt-3 text-lg text-muted-foreground">{children}</p>
				<div className="mt-7 flex flex-wrap items-center justify-center gap-3">{actions}</div>
			</main>
		</div>
	);
}
