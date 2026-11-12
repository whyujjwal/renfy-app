"use client";

import { useEffect, useRef, useState } from "react";
import { CodeFrame } from "@/components/ui/code-frame";
import { Spinner } from "@/components/ui/spinner";
import { renderRich, RICH_LABELS, type RichLanguage } from "@/lib/rich-render";
import { sanitizeSvg } from "@/lib/rich-svg";

/** A SMILES or ABC block drawn as a picture. While it draws, and if it cannot be drawn, the learner sees the code. */
export function RichBlock({ language, source }: { language: RichLanguage; source: string }) {
	const host = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"drawing" | "done" | "failed">("drawing");
	const [problem, setProblem] = useState("");
	useEffect(() => {
		let live = true;
		setState("drawing");
		renderRich(language, source)
			.then((svg) => {
				if (!live || !host.current) return;
				host.current.replaceChildren(sanitizeSvg(svg, RICH_LABELS[language]));
				setState("done");
			})
			.catch((e: unknown) => {
				if (!live) return;
				setProblem(e instanceof Error ? e.message : "This block could not be drawn.");
				setState("failed");
			});
		return () => {
			live = false;
		};
	}, [language, source]);
	if (state === "failed") {
		return (
			<div>
				<p role="status" className="mt-3 text-sm text-muted-foreground">
					{problem} Here is the code instead.
				</p>
				<CodeFrame code={source} language={language} />
			</div>
		);
	}
	return (
		<figure className="my-3 overflow-x-auto rounded-xl border border-border bg-card p-4" style={{ ["--rcb-ink" as string]: "var(--rf-foreground)", ["--rcb-soft" as string]: "var(--rf-muted-foreground)" }}>
			{state === "drawing" ? (
				<div className="flex min-h-16 items-center gap-2 text-sm text-muted-foreground">
					<Spinner className="size-4" label="Drawing" />
					Drawing
				</div>
			) : null}
			<div ref={host} className="[&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" />
		</figure>
	);
}
