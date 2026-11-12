"use client";

/**
 * Import a list: paste any list, see what Renfy makes of it, name it and
 * create the track. The preview is read in the browser with the same parser
 * the server uses. ImportBody is props in, markup out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useMutate } from "@renfy/client/react";
import { parseTrackList, trackNameFrom, type ImportItem, type ImportKind } from "@renfy/core/track-import";
import { Button, Card, Equipment, Field, Input, Stage, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { hostOf, messageOf } from "./track-utils";

export const IMPORT_TEXT_MAX = 200_000;

const PLACEHOLDER = `# Arrays
- [x] Two Sum - Easy
- [Valid Anagram](https://leetcode.com/problems/valid-anagram/) Easy
- Merge Intervals: https://leetcode.com/problems/merge-intervals/
# Graphs
- Number of Islands (Medium)`;

const SHOWN_UNITS = 3;
const SHOWN_ITEMS = 4;
const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function ItemLine({ item, showDifficulty }: { item: ImportItem; showDifficulty: boolean }) {
	return (
		<li className="flex items-center gap-2 py-1.5 text-base">
			{item.done ? <Check className="size-4 shrink-0 text-success" aria-label="Done" /> : null}
			<span className={cn("min-w-0 flex-1 truncate", item.done && "text-muted-foreground line-through")}>{item.title}</span>
			{showDifficulty && item.difficulty ? <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-sm font-medium text-muted-foreground">{DIFFICULTY[item.difficulty]}</span> : null}
			{item.url && hostOf(item.url) ? <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">{hostOf(item.url)}</span> : null}
		</li>
	);
}

/** What the pasted text would become, in words. */
export function summarizeList(units: number, items: number, done: number): string {
	return [plural(units, "unit", "units"), plural(items, "item", "items"), ...(done > 0 ? [`${done} already done`] : [])].join(", ");
}

export interface ImportBodyProps {
	text: string;
	name: string;
	kind: ImportKind;
	busy: boolean;
	error: string | null;
	onText: (text: string) => void;
	onName: (name: string) => void;
	onKind: (kind: ImportKind) => void;
	onCreate: () => void;
}

export function ImportBody({ text, name, kind, busy, error, onText, onName, onKind, onCreate }: ImportBodyProps) {
	const parsed = useMemo(() => parseTrackList(text, kind), [text, kind]);
	const items = parsed.units.reduce((n, u) => n + u.items.length, 0);
	const done = parsed.units.reduce((n, u) => n + u.items.filter((i) => i.done).length, 0);
	const pasted = text.trim() !== "";
	const tooLong = text.length > IMPORT_TEXT_MAX;
	const needsName = items > 0 && name.trim() === "";
	const ready = items > 0 && name.trim() !== "" && !busy && !tooLong;
	return (
		<>
			<Stage title="Import a list" equipment={<Equipment kind="cube" size={112} float className="max-sm:size-20!" />}>
				Paste a list from a website, a Markdown file or your notes. Headings become units, and checked items start out done.
			</Stage>
			{error ? (
				<p role="alert" className="mt-6 text-base text-destructive">
					{error}
				</p>
			) : null}
			<form
				className="mt-9 grid gap-x-12 gap-y-6 lg:grid-cols-2"
				onSubmit={(e) => {
					e.preventDefault();
					if (ready) onCreate();
				}}
			>
				<div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
					<Field label="Your list" error={tooLong ? "That list is too long. The most Renfy can read is 200 KB." : null}>
						{(p) => <Textarea {...p} className="min-h-72 font-mono text-sm" value={text} rows={12} placeholder={PLACEHOLDER} onChange={(e) => onText(e.target.value)} />}
					</Field>
					<Field label="Name">{(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => onName(e.target.value)} />}</Field>
					<div className="space-y-2">
						<span id="kind-label" className="block text-base font-medium">
							What are they?
						</span>
						<div role="radiogroup" aria-labelledby="kind-label" className="flex flex-wrap gap-2">
							{(
								[
									["problem", "Problems to solve"],
									["lesson", "Things to study"],
								] as const
							).map(([value, label]) => (
								<Button key={value} role="radio" aria-checked={kind === value} size="lg" className="rounded-full" variant={kind === value ? "default" : "secondary"} onClick={() => onKind(value)}>
									{label}
								</Button>
							))}
						</div>
					</div>
				</div>

				<Card aria-label="Preview" className="min-w-0 space-y-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[34rem] lg:self-start lg:overflow-y-auto">
					{!pasted ? (
						<p className="text-base text-muted-foreground">Your list will show up here.</p>
					) : items === 0 ? (
						<p className="text-base text-muted-foreground">Renfy found nothing to import. Paste one item per line.</p>
					) : (
						<>
							<p className="font-display text-xl font-bold leading-tight">{summarizeList(parsed.units.length, items, done)}</p>
							{parsed.skipped > 0 ? <p className="text-sm text-muted-foreground">Renfy left out {plural(parsed.skipped, "line", "lines")} it could not use.</p> : null}
							<div className="space-y-4 pt-2">
								{parsed.units.slice(0, SHOWN_UNITS).map((u, n) => (
									<div key={n}>
										<h3 className="font-sans text-base font-medium tracking-normal">
											{u.title} <span className="font-normal text-muted-foreground">({plural(u.items.length, "item", "items")})</span>
										</h3>
										<ul className="divide-y divide-border">
											{u.items.slice(0, SHOWN_ITEMS).map((item, i) => (
												<ItemLine key={i} item={item} showDifficulty={kind === "problem"} />
											))}
										</ul>
										{u.items.length > SHOWN_ITEMS ? <p className="pt-1 text-sm text-muted-foreground">and {u.items.length - SHOWN_ITEMS} more</p> : null}
									</div>
								))}
								{parsed.units.length > SHOWN_UNITS ? <p className="text-sm text-muted-foreground">and {plural(parsed.units.length - SHOWN_UNITS, "more unit", "more units")}</p> : null}
							</div>
						</>
					)}
				</Card>

				<div className="flex flex-wrap items-center gap-3 lg:col-start-1 lg:row-start-2">
					<Button type="submit" size="xl" disabled={!ready}>
						{busy ? "Creating" : "Create track"}
					</Button>
					{needsName ? <span className="text-base text-muted-foreground">Give your track a name.</span> : null}
					<Link href="/tracks" className="inline-flex min-h-10 items-center text-base font-medium text-muted-foreground hover:text-foreground">
						Cancel
					</Link>
				</div>
			</form>
		</>
	);
}

export function ImportPage() {
	const router = useRouter();
	const create = useMutation(useMutate("importTrack", { invalidates: ["tracks", "today"] }));
	const [text, setText] = useState("");
	const [name, setName] = useState("");
	const [nameTouched, setNameTouched] = useState(false);
	const [kind, setKind] = useState<ImportKind>("problem");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const submit = async () => {
		setBusy(true);
		setError(null);
		try {
			const { trackId } = await create.mutateAsync({ body: { kind, title: name.trim(), text } });
			router.push(`/tracks/${encodeURIComponent(trackId)}`);
		} catch (err) {
			setError(messageOf(err, "The track was not created. Try again."));
			setBusy(false);
		}
	};

	return (
		<ImportBody
			text={text}
			name={name}
			kind={kind}
			busy={busy}
			error={error}
			onText={(next) => {
				setText(next);
				if (!nameTouched) setName(trackNameFrom(next));
			}}
			onName={(n) => {
				setNameTouched(true);
				setName(n);
			}}
			onKind={setKind}
			onCreate={() => void submit()}
		/>
	);
}
