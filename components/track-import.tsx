"use client";

/**
 * IMPORT A LIST (Renfy): paste any list, see what Renfy makes of it, name it
 * and create the track. TrackImportBody is pure props in, markup out (the
 * render-test seam); TrackImport holds the state and talks to
 * /api/courses/import.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon } from "lucide-react";
import { Equipment } from "@/components/gym/equipment-img";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseTrackList, trackNameFrom, type ImportItem, type ImportKind } from "@/src/core";

export type { ImportKind };

const PLACEHOLDER = `# Arrays
- [x] Two Sum - Easy
- [Valid Anagram](https://leetcode.com/problems/valid-anagram/) Easy
- Merge Intervals: https://leetcode.com/problems/merge-intervals/
# Graphs
- Number of Islands (Medium)`;

const IMPORT_TEXT_MAX_BYTES = 200 * 1024; // matches src/server/courses.ts
const TOO_LONG = "That list is too long. The most Renfy can read is 200 KB.";
const NOTHING = "Renfy found nothing to import. Paste one item per line.";
const SHOWN_UNITS = 3;
const SHOWN_ITEMS = 4;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

function hostOf(url: string): string {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return "";
	}
}

function ItemLine({ item, showDifficulty }: { item: ImportItem; showDifficulty: boolean }) {
	return (
		<li className="flex items-center gap-2 py-1 text-sm">
			{item.done && <CheckIcon className="size-4 shrink-0 text-success" aria-label="Done" />}
			<span className={`min-w-0 flex-1 truncate ${item.done ? "text-muted-foreground line-through" : ""}`}>{item.title}</span>
			{showDifficulty && item.difficulty && (
				<span data-testid="preview-difficulty" className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[12px] font-medium text-secondary-foreground">
					{DIFFICULTY[item.difficulty]}
				</span>
			)}
			{item.url && hostOf(item.url) && <span className="shrink-0 text-[13px] text-muted-foreground">{hostOf(item.url)}</span>}
		</li>
	);
}

export interface TrackImportBodyProps {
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

export function TrackImportBody({ text, name, kind, busy, error, onText, onName, onKind, onCreate }: TrackImportBodyProps) {
	const parsed = useMemo(() => parseTrackList(text, kind), [text, kind]);
	const items = parsed.units.reduce((n, u) => n + u.items.length, 0);
	const done = parsed.units.reduce((n, u) => n + u.items.filter((i) => i.done).length, 0);
	const pasted = text.trim() !== "";
	const tooLong = new TextEncoder().encode(text).length > IMPORT_TEXT_MAX_BYTES;
	const needsName = items > 0 && name.trim() === "";
	const ready = items > 0 && name.trim() !== "" && !busy && !tooLong;
	const summary = [plural(parsed.units.length, "unit", "units"), plural(items, "item", "items"), ...(done > 0 ? [`${done} already done`] : [])].join(", ");
	return (
		<>
			<section className="rf-stage rf-lanes">
				<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
					<div className="relative z-10 min-w-0 max-w-[34rem]">
						<h1 className="font-display text-[40px] font-bold leading-[1.02] sm:text-[46px]">Import a list</h1>
						<p className="mt-3 text-base text-muted-foreground">
							Paste a list from a website, a Markdown file or your notes. Headings become units, and checked items start out done.
						</p>
					</div>
					<div className="relative z-10 shrink-0 self-end" aria-hidden="true">
						<Equipment kind="cube" size={150} className="rf-float h-auto w-[90px] sm:w-[130px] lg:w-[150px]" />
					</div>
				</div>
			</section>
			{error && <p role="alert" className="mt-6 text-sm text-destructive">{error}</p>}
			<form
				className="mt-9 grid gap-x-12 gap-y-6 lg:grid-cols-2"
				onSubmit={(e) => {
					e.preventDefault();
					if (ready) onCreate();
				}}
			>
				<div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
					<div className="space-y-1.5">
						<label htmlFor="import-text" className="block text-[15px] font-semibold">Your list</label>
						<Textarea id="import-text" data-testid="import-text" className="min-h-72 bg-card font-mono text-[13px]" value={text} rows={12} placeholder={PLACEHOLDER} aria-invalid={tooLong || undefined} onChange={(e) => onText(e.target.value)} />
						{tooLong && <p role="alert" className="text-sm text-destructive">{TOO_LONG}</p>}
					</div>
					<div className="space-y-1.5">
						<label htmlFor="import-name" className="block text-[15px] font-semibold">Name</label>
						<Input id="import-name" data-testid="import-name" className="h-10 bg-card" value={name} maxLength={120} onChange={(e) => onName(e.target.value)} />
					</div>
					<div className="space-y-2">
						<span id="kind-label" className="block text-[15px] font-semibold">What are they?</span>
						<div role="radiogroup" aria-labelledby="kind-label" className="flex flex-wrap gap-2">
							{([["problem", "Problems to solve"], ["lesson", "Things to study"]] as const).map(([value, label]) => (
								<Button key={value} type="button" role="radio" aria-checked={kind === value} size="lg" className="rounded-full" variant={kind === value ? "default" : "secondary"} onClick={() => onKind(value)}>
									{label}
								</Button>
							))}
						</div>
					</div>
				</div>

				<section
					aria-label="Preview"
					data-testid="import-preview"
					className="min-w-0 space-y-2 rounded-2xl border border-border bg-card p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[34rem] lg:self-start lg:overflow-y-auto"
				>
					{!pasted ? (
						<p className="text-sm text-muted-foreground">Your list will show up here.</p>
					) : items === 0 ? (
						<p className="text-sm text-muted-foreground">{NOTHING}</p>
					) : (
						<>
							<p className="font-display text-[19px] font-bold leading-tight">{summary}</p>
							{parsed.skipped > 0 && (
								<p className="text-[13px] text-muted-foreground">Renfy left out {plural(parsed.skipped, "line", "lines")} it couldn’t use.</p>
							)}
							<div className="space-y-4 pt-2">
								{parsed.units.slice(0, SHOWN_UNITS).map((u, n) => (
									<div key={n}>
										<h3 className="text-sm font-semibold">{u.title} <span className="font-normal text-muted-foreground">({plural(u.items.length, "item", "items")})</span></h3>
										<ul className="divide-y divide-border">
											{u.items.slice(0, SHOWN_ITEMS).map((item, i) => <ItemLine key={i} item={item} showDifficulty={kind === "problem"} />)}
										</ul>
										{u.items.length > SHOWN_ITEMS && <p className="pt-1 text-[13px] text-muted-foreground">and {u.items.length - SHOWN_ITEMS} more</p>}
									</div>
								))}
								{parsed.units.length > SHOWN_UNITS && <p className="text-[13px] text-muted-foreground">and {plural(parsed.units.length - SHOWN_UNITS, "more unit", "more units")}</p>}
							</div>
						</>
					)}
				</section>

				<div className="flex flex-wrap items-center gap-3 lg:col-start-1 lg:row-start-2">
					<Button type="submit" size="xl" disabled={!ready}>{busy ? "Creating…" : "Create track"}</Button>
					{needsName && <span className="text-sm text-muted-foreground">Give your track a name.</span>}
				</div>
			</form>
		</>
	);
}

export function TrackImport() {
	const router = useRouter();
	const [text, setText] = useState("");
	const [name, setName] = useState("");
	const [nameTouched, setNameTouched] = useState(false);
	const [kind, setKind] = useState<ImportKind>("problem");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const changeText = (next: string) => {
		setText(next);
		if (!nameTouched) setName(trackNameFrom(next));
	};

	const create = async () => {
		setBusy(true);
		setError(null);
		try {
			const res = await fetch("/api/courses/import", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: name.trim(), text, kind }),
			});
			const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
			if (!res.ok || !body.id) {
				setError(body.error ?? "The track wasn’t created. Try again.");
				setBusy(false);
				return;
			}
			router.push(`/tracks/${encodeURIComponent(body.id)}`);
		} catch {
			setError("The track wasn’t created. Try again.");
			setBusy(false);
		}
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<Link href="/tracks" className="max-md:-mx-2 max-md:inline-flex max-md:min-h-10 max-md:items-center max-md:px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Tracks</Link>
				<span className="text-sm text-muted-foreground" aria-hidden="true">/</span>
				<span className="text-sm font-semibold">Import a list</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<TrackImportBody
						text={text}
						name={name}
						kind={kind}
						busy={busy}
						error={error}
						onText={changeText}
						onName={(n) => {
							setNameTouched(true);
							setName(n);
						}}
						onKind={setKind}
						onCreate={() => void create()}
					/>
				</div>
			</main>
		</div>
	);
}
