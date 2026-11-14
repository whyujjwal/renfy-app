"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PROFILE_BLOCKS, type ProfileBlock } from "@renfy/core/profile";
import { Button, Chip, Dialog, LinkButton } from "@/components/ui";
import { badgeMarkdown } from "@/lib/profile-share";
import { cn } from "@/lib/cn";
import { BLOCK_LABELS } from "./blocks";

/** The address as people read it: no scheme. */
const bare = (url: string): string => url.replace(/^https?:\/\//, "");

/** Copies text on request and says so for two seconds. Some browsers refuse; the text is on screen to select by hand. */
function useCopy(text: string): { copied: boolean; copy: () => Promise<void> } {
	const [copied, setCopied] = useState(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// Nothing to do: see above.
		}
	}
	return { copied, copy };
}

function CopyButton({ text, className }: { text: string; className?: string }) {
	const { copied, copy } = useCopy(text);
	return (
		<Button variant="secondary" size="sm" onClick={() => void copy()} className={className}>
			{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
			{copied ? "Copied" : "Copy"}
		</Button>
	);
}

/** The address with a Copy button. */
function Address({ url }: { url: string }) {
	return (
		<span className="inline-flex min-h-[34px] max-w-full items-center gap-2.5 rounded-[9px] border border-border bg-secondary py-0.5 pl-3 pr-1 text-foreground">
			<a href={url} target="_blank" rel="noreferrer" className="min-w-0 break-all font-mono text-[12.5px] underline-offset-4 hover:underline">
				{bare(url)}
			</a>
			<CopyButton text={url} className="h-7 rounded-[6px] px-2 text-[12.5px] text-primary max-md:h-9" />
		</span>
	);
}

/** The badge for a README or a site: the picture as it will look, the Markdown line, and a way to copy it. */
function BadgeDialog({ open, onClose, url, name }: { open: boolean; onClose: () => void; url: string; name: string }) {
	// The preview comes from this site; the line to paste carries the full address.
	let path = "";
	try {
		path = new URL(url).pathname;
	} catch {
		path = "";
	}
	const markdown = badgeMarkdown(name, url);
	return (
		<Dialog open={open} onClose={onClose} title="Get the badge" description="Paste this into a README or your own site. It shows what you are learning and updates by itself." className="sm:max-w-lg">
			<div className="rounded-xl border border-border bg-secondary p-3">
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={`${path}/badge.svg`} width={480} height={120} alt={`${name || "Your"} badge`} className="block h-auto w-full max-w-[480px]" />
			</div>
			<label htmlFor="badge-markdown" className="mt-4 block text-[13.5px] font-medium">
				Markdown
			</label>
			<div className="mt-1.5 flex items-center gap-2">
				<input id="badge-markdown" readOnly value={markdown} onFocus={(e) => e.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-[9px] border border-border bg-background px-3 font-mono text-[12.5px]" />
				<CopyButton text={markdown} className="h-10" />
			</div>
			<p className="mt-3 text-[13px] text-muted-foreground">
				For a dark page, add <span className="font-mono">?theme=dark</span> to the picture&apos;s address.
			</p>
			<div className="mt-5 flex justify-end">
				<Button variant="secondary" onClick={onClose}>
					Close
				</Button>
			</div>
		</Dialog>
	);
}

/** One block's switch: a pill that turns the part on or off at once. */
function BlockSwitch({ id, on, disabled, onChange }: { id: ProfileBlock; on: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={on}
			disabled={disabled}
			onClick={() => onChange(!on)}
			className={cn("inline-flex h-[34px] items-center gap-[9px] rounded-full border border-border bg-card pl-2.5 pr-3 text-[13.5px] font-medium transition-colors hover:bg-accent disabled:opacity-60 max-md:h-10", !on && "text-muted-foreground")}
		>
			<span aria-hidden="true" className={cn("relative h-4 w-[26px] shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-input")}>
				<span className={cn("absolute top-0.5 size-3 rounded-full bg-white transition-all", on ? "left-[12px]" : "left-0.5")} />
			</span>
			{BLOCK_LABELS[id]}
		</button>
	);
}

/**
 * The learner's strip above their page: it says the page is shown as others see it, whether it is
 * public, where it lives, and has one switch per block, saved at once.
 */
export function OwnerBar({
	live,
	url,
	name,
	hidden,
	busy,
	onToggle,
}: {
	live: boolean;
	url: string | null;
	name: string;
	hidden: readonly ProfileBlock[];
	busy: boolean;
	onToggle: (id: ProfileBlock, shown: boolean) => void;
}) {
	const [badge, setBadge] = useState(false);
	return (
		<div>
			<div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 border-b border-border px-[18px] py-3.5 @min-[640px]:px-7">
				<strong className="text-[15px] font-semibold">Your page, as others see it</strong>
				<Chip tone={live ? "brand" : "neutral"}>{live ? "Public" : "Private"}</Chip>
				{live && url ? <Address url={url} /> : null}
				<div className="ml-auto flex flex-wrap items-center gap-2">
					{live && url ? (
						<Button variant="secondary" size="sm" onClick={() => setBadge(true)}>
							Get the badge
						</Button>
					) : null}
					<LinkButton href="/settings/profile" size="sm">
						Edit name and bio
					</LinkButton>
				</div>
			</div>
			{live && url ? <BadgeDialog open={badge} onClose={() => setBadge(false)} url={url} name={name} /> : null}
			{!live ? <p className="border-b border-border px-[18px] py-3 text-[13.5px] text-muted-foreground @min-[640px]:px-7">Nobody else can see this. Turn on your public page in Settings to share it.</p> : null}
			<div className="grid gap-3 border-b border-border px-[18px] pb-5 pt-[18px] @min-[640px]:px-7 @min-[900px]:grid-cols-[180px_1fr] @min-[900px]:gap-5">
				<div>
					<h2 className="font-ui text-[14px] font-semibold tracking-normal">What the page shows</h2>
					<p className="mt-0.5 text-[13px] text-muted-foreground">Switch a block off and it leaves the public page at once.</p>
				</div>
				<div className="flex flex-wrap gap-2">
					{PROFILE_BLOCKS.map((id) => (
						<BlockSwitch key={id} id={id} on={!hidden.includes(id)} disabled={busy} onChange={(next) => onToggle(id, next)} />
					))}
				</div>
			</div>
		</div>
	);
}
