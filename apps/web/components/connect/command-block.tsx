"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui";

/** Copies text. Returns false when the browser will not let it. */
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

/** A command or token in a mono block that scrolls sideways on its own, with a copy button. */
export function CommandBlock({ text, label }: { text: string; label: string }) {
	const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

	async function copy() {
		setState((await copyText(text)) ? "copied" : "failed");
		if (timer.current) clearTimeout(timer.current);
		timer.current = setTimeout(() => setState("idle"), 2500);
	}

	return (
		<div>
			<div className="flex items-stretch gap-2">
				<pre tabIndex={0} aria-label={label} className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-input bg-secondary px-3.5 py-2.5 font-mono text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
					<code>{text}</code>
				</pre>
				<Button variant="secondary" aria-label={`Copy: ${label}`} onClick={() => void copy()} className="self-start">
					{state === "copied" ? <Check /> : <Copy />}
					{state === "copied" ? "Copied" : "Copy"}
				</Button>
			</div>
			<p role="status" aria-live="polite" className="min-h-5 pt-1 text-sm text-muted-foreground">
				{state === "failed" ? "Your browser did not allow copying. Select the text and copy it." : ""}
			</p>
		</div>
	);
}
