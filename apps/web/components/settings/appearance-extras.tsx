"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { exportTheme, HEADING_WEIGHTS, parseThemeFile, READING_FONTS, READING_SIZES, type Appearance, type ThemeFile } from "@renfy/core/appearance";
import { THEME_PRESETS } from "@renfy/core/theme-presets";
import { Button, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useSaveWorkspace, useWorkspace } from "@/components/workspace/use-workspace";
import { downloadText } from "./helpers";
import { Panel, Status } from "./ui";

const WEIGHT_WORDS: Record<(typeof HEADING_WEIGHTS)[number], string> = { 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold" };

/** A small picture of a palette: the page, a card, the accent, and two lines of text. The colors are the theme's own. */
function Swatch({ theme }: { theme: ThemeFile | null }) {
	if (!theme) {
		return (
			<span aria-hidden="true" className="flex h-12 w-full items-stretch overflow-hidden rounded-lg border border-border">
				<span className="flex-1 bg-background" />
				<span className="flex-1 bg-card" />
				<span className="w-3 bg-brand" />
			</span>
		);
	}
	const c = theme.colors;
	return (
		<span aria-hidden="true" className="flex h-12 w-full flex-col justify-center gap-1 rounded-lg border px-2" style={{ background: c.background, borderColor: c.border }}>
			<span className="flex items-center gap-1.5">
				<span className="size-2.5 rounded-full" style={{ background: c.accent }} />
				<span className="h-1.5 w-10 rounded-full" style={{ background: c.text }} />
			</span>
			<span className="flex items-center gap-1.5">
				<span className="h-3 w-6 rounded-sm" style={{ background: c.surface, border: `1px solid ${c.border}` }} />
				<span className="h-1.5 w-8 rounded-full" style={{ background: c.textMuted }} />
				<span className="h-1.5 w-3 rounded-full" style={{ background: c.bold }} />
			</span>
		</span>
	);
}

function ThemeCard({ name, sub, theme, on, disabled, onPick }: { name: string; sub: string; theme: ThemeFile | null; on: boolean; disabled: boolean; onPick: () => void }) {
	return (
		<button
			type="button"
			role="radio"
			aria-checked={on}
			aria-label={name}
			disabled={disabled}
			onClick={onPick}
			className={cn("flex min-h-14 flex-col gap-2 rounded-2xl border p-3 text-left transition-colors", on ? "border-primary bg-brand-soft" : "border-input bg-card hover:bg-accent")}
		>
			<Swatch theme={theme} />
			<span>
				<span className="block text-base font-medium">{name}</span>
				<span className="block text-sm text-muted-foreground">{sub}</span>
			</span>
		</button>
	);
}

function Choice({ label, on, onPick, disabled, className }: { label: string; on: boolean; onPick: () => void; disabled: boolean; className?: string }) {
	return (
		<button
			type="button"
			role="radio"
			aria-checked={on}
			disabled={disabled}
			onClick={onPick}
			className={cn("inline-flex min-h-10 items-center rounded-full border px-4 text-base transition-colors md:min-h-9", on ? "border-primary bg-brand-soft text-primary" : "border-input bg-card hover:bg-accent", className)}
		>
			{label}
		</button>
	);
}

function ColorRow({ id, label, hint, value, fallback, clearLabel, disabled, onChange }: { id: string; label: string; hint: string; value: string | null; fallback: string; clearLabel: string; disabled: boolean; onChange: (v: string | null) => void }) {
	return (
		<div className="flex flex-wrap items-center gap-3">
			<input id={id} type="color" aria-label={label} value={value ?? fallback} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="size-10 shrink-0 cursor-pointer rounded-[9px] border border-input bg-card p-1" />
			<div className="min-w-0 flex-1">
				<label htmlFor={id} className="block text-base font-medium">
					{label}
				</label>
				<p className="text-sm text-muted-foreground">{value ? `${value}. ${hint}` : `Using the theme. ${hint}`}</p>
			</div>
			{value ? (
				<Button variant="ghost" size="sm" disabled={disabled} aria-label={clearLabel} onClick={() => onChange(null)}>
					Clear
				</Button>
			) : null}
		</div>
	);
}

/** Themes, reading font and size, heading weight and three colors. Saved to the account and applied everywhere. */
export function AppearanceExtras() {
	const prefs = useWorkspace();
	const { save, saved, error, busy } = useSaveWorkspace();
	const [importError, setImportError] = useState<string | null>(null);
	const [size, setSize] = useState<number | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

	if (!prefs) {
		return (
			<div className="flex justify-center py-10">
				<Spinner className="size-5" label="Loading appearance" />
			</div>
		);
	}
	const a = prefs.appearance;
	const change = (patch: Partial<Appearance>) => save({ appearance: { ...a, ...patch } });
	const picked = a.customTheme?.name ?? null;

	async function onFile(e: ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		setImportError(null);
		const parsed = parseThemeFile(await file.text());
		if (!parsed.ok) {
			setImportError(`${parsed.error} Nothing was changed.`);
			return;
		}
		await change({ customTheme: parsed.theme });
	}

	return (
		<>
			<Panel title="Theme" intro="A theme restyles the whole app with a matched set of colors. It follows you to every device.">
				<div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					<ThemeCard name="Renfy" sub="Light, dark or system, from the choice above" theme={null} on={picked === null} disabled={busy} onPick={() => void change({ customTheme: null })} />
					{THEME_PRESETS.map((t) => (
						<ThemeCard key={t.name} name={t.name} sub={t.mode === "dark" ? "Dark" : "Light"} theme={t} on={picked === t.name} disabled={busy} onPick={() => void change({ customTheme: t })} />
					))}
					{a.customTheme && !THEME_PRESETS.some((t) => t.name === a.customTheme!.name) ? (
						<ThemeCard name={a.customTheme.name} sub="Imported" theme={a.customTheme} on disabled={busy} onPick={() => undefined} />
					) : null}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<label className="inline-flex min-h-10 cursor-pointer items-center rounded-[9px] border border-input bg-card px-4 text-base font-medium hover:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary md:min-h-9">
						Import a theme file
						<input type="file" accept="application/json,.json" aria-label="Import a theme file" onChange={(e) => void onFile(e)} className="sr-only" />
					</label>
					{a.customTheme ? (
						<Button variant="secondary" onClick={() => downloadText(`${a.customTheme!.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`, exportTheme(a.customTheme!, a), "application/json")}>
							Export theme file
						</Button>
					) : null}
				</div>
				<p className="text-sm text-muted-foreground">A theme file is JSON with a name, a mode and twelve hex colors. Export one to see the shape.</p>
				{importError ? (
					<p role="alert" className="text-sm text-destructive">
						{importError}
					</p>
				) : null}
			</Panel>

			<Panel title="Reading" intro="How lessons look on the page.">
				<div role="radiogroup" aria-label="Reading font" className="flex flex-wrap gap-2">
					{READING_FONTS.map((f) => (
						<Choice key={f.id} label={f.id === "serif" ? "Serif" : f.id === "sans" ? "Sans serif" : f.id === "mono" ? "Monospace" : "Renfy default"} on={a.readingFont === f.id} disabled={busy} onPick={() => void change({ readingFont: f.id })} />
					))}
				</div>
				<div className="space-y-1.5">
					<label htmlFor="reading-size" className="block text-base font-medium">
						Reading size
					</label>
					<div className="flex items-center gap-3">
						<input
							id="reading-size"
							type="range"
							min={READING_SIZES.min}
							max={READING_SIZES.max}
							step={1}
							value={size ?? a.readingSize}
							onChange={(e) => {
								const v = Number(e.target.value);
								setSize(v);
								if (timer.current) clearTimeout(timer.current);
								timer.current = setTimeout(() => void change({ readingSize: v }).then(() => setSize(null)), 300);
							}}
							className="h-10 w-full max-w-xs accent-[var(--rf-primary)]"
						/>
						<span className="w-12 font-mono text-[13px]">{size ?? a.readingSize} px</span>
					</div>
				</div>
				<div>
					<p id="heading-weight" className="mb-2 text-base font-medium">
						Heading weight
					</p>
					<div role="radiogroup" aria-labelledby="heading-weight" className="flex flex-wrap gap-2">
						{HEADING_WEIGHTS.map((w) => (
							<Choice key={w} label={WEIGHT_WORDS[w]} on={a.headingWeight === w} disabled={busy} onPick={() => void change({ headingWeight: w })} />
						))}
					</div>
				</div>
				<div className="rf-prose max-w-prose rounded-[14px] border border-border bg-background p-4" aria-label="Preview of lesson text">
					<h3>How a lesson reads</h3>
					<p>
						A <strong>bold idea</strong> and an <em>emphasised one</em>, with <code>some code</code> beside them.
					</p>
				</div>
			</Panel>

			<Panel title="Colors" intro="Change one color without changing the theme. Your choice stays when you pick another theme.">
				<ColorRow id="color-background" label="Page background color" hint="The color behind lessons." value={a.background} fallback="#fcffff" clearLabel="Use the theme color for the page background" disabled={busy} onChange={(v) => void change({ background: v })} />
				<ColorRow id="color-bold" label="Bold text color" hint="Bold words in lessons." value={a.bold} fallback="#062c40" clearLabel="Use the theme color for bold text" disabled={busy} onChange={(v) => void change({ bold: v })} />
				<ColorRow id="color-italic" label="Italic text color" hint="Italic words in lessons." value={a.italic} fallback="#062c40" clearLabel="Use the theme color for italic text" disabled={busy} onChange={(v) => void change({ italic: v })} />
				<Status saved={saved} error={error} />
			</Panel>
		</>
	);
}
