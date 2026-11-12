"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

/** Code in a quiet frame: the language, a copy button, and its own scrolling so a long line never widens the page. */
export function CodeFrame({ code, language, lineNumbers = false, className }: { code: string; language?: string; lineNumbers?: boolean; className?: string }) {
	const [copied, setCopied] = useState(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {
			/* the browser said no; the code is still on screen to select */
		}
	}
	const lines = code.replace(/\n$/, "").split("\n");
	return (
		<figure className={cn("my-3 overflow-hidden rounded-xl border border-border bg-secondary", className)}>
			<figcaption className="flex min-h-10 items-center justify-between gap-3 border-b border-border px-3.5 text-sm text-muted-foreground">
				<span>{language || "Code"}</span>
				<button
					type="button"
					onClick={copy}
					aria-label={copied ? "Copied" : "Copy the code"}
					title={copied ? "Copied" : "Copy"}
					className="flex size-10 items-center justify-center rounded-lg hover:bg-accent hover:text-foreground md:size-8"
				>
					{copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
				</button>
			</figcaption>
			<div className="flex max-h-[28rem] overflow-auto">
				{lineNumbers ? (
					<span aria-hidden="true" className="select-none border-r border-border px-3 py-3 text-right font-mono text-sm leading-relaxed text-muted-foreground">
						{lines.map((_, i) => (
							<span key={i} className="block">
								{i + 1}
							</span>
						))}
					</span>
				) : null}
				<pre className="m-0 min-w-0 flex-1 bg-transparent p-3 font-mono text-sm leading-relaxed text-foreground">
					<code>{code.replace(/\n$/, "")}</code>
				</pre>
			</div>
		</figure>
	);
}
