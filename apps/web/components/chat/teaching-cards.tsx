"use client";

/**
 * What the tutor's teaching tools put in the transcript: the learner's attachments, a picture with marks,
 * and background work (research notes, a figure, an interactive demonstration).
 *
 * Model-written pages run only in a sandboxed frame: `sandbox="allow-scripts"` (never allow-same-origin),
 * loaded with srcdoc under a policy that allows no network. Model-written figures are checked against an
 * allow-list and shown as an image, where scripts cannot run.
 */
import { FileText, Image as ImageIcon } from "lucide-react";
import { checkSvg, DEMO_SANDBOX, demoSrcdoc, type FileRef, type ImageMark } from "@renfy/core/teaching";
import type { TranscriptItem } from "@renfy/core/contract";
import { cn } from "@/lib/cn";
import { Chip, Markdown, Spinner } from "@/components/ui";

export const fileUrl = (id: string) => `/api/v1/files/${encodeURIComponent(id)}/content`;

/** The files on one of the learner's messages, small and to the right like the message. */
export function LearnerFiles({ files }: { files: FileRef[] }) {
	return (
		<ul aria-label="Attached files" className="flex flex-wrap justify-end gap-2">
			{files.map((f) => (
				<li key={f.id}>
					{f.kind === "image" ? (
						// eslint-disable-next-line @next/next/no-img-element
						<img src={fileUrl(f.id)} alt={f.name} loading="lazy" className="h-20 max-w-40 rounded-xl border border-border bg-secondary object-cover" />
					) : (
						<span className="flex h-10 max-w-52 items-center gap-2 rounded-xl border border-border bg-secondary px-3 text-sm">
							<FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
							<span className="truncate">{f.name}</span>
						</span>
					)}
				</li>
			))}
		</ul>
	);
}

// ------------------------------------------------------------------ a picture with marks

const INK = "var(--color-primary)";
const OUTLINE = "var(--color-background)";

function Marks({ marks, w, h }: { marks: ImageMark[]; w: number; h: number }) {
	const unit = Math.max(w, h);
	const line = unit * 0.005;
	const font = unit * 0.026;
	const outline = line * 2.6;
	const words = (text: string, x: number, y: number, anchor: "start" | "middle" = "start") => (
		<text x={x} y={y} fontSize={font} fontWeight={600} textAnchor={anchor} fill={INK} stroke={OUTLINE} strokeWidth={font * 0.28} paintOrder="stroke" strokeLinejoin="round" fontFamily="inherit">
			{text}
		</text>
	);
	return (
		<>
			{marks.map((m, i) => {
				if (m.type === "arrow") {
					const x1 = m.x1 * w, y1 = m.y1 * h, x2 = m.x2 * w, y2 = m.y2 * h;
					const a = Math.atan2(y2 - y1, x2 - x1);
					const head = unit * 0.026;
					const p = [
						[x2, y2],
						[x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45)],
						[x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45)],
					]
						.map((q) => q.join(","))
						.join(" ");
					return (
						<g key={i} data-mark="arrow">
							<line x1={x1} y1={y1} x2={x2} y2={y2} stroke={OUTLINE} strokeWidth={outline} strokeLinecap="round" />
							<polygon points={p} fill={OUTLINE} stroke={OUTLINE} strokeWidth={outline} strokeLinejoin="round" />
							<line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={line} strokeLinecap="round" />
							<polygon points={p} fill={INK} />
							{m.label ? words(m.label, x1, y1 - font * 0.6) : null}
						</g>
					);
				}
				if (m.type === "box") {
					const x = m.x * w, y = m.y * h;
					return (
						<g key={i} data-mark="box">
							<rect x={x} y={y} width={m.w * w} height={m.h * h} rx={line * 2} fill="none" stroke={OUTLINE} strokeWidth={outline} />
							<rect x={x} y={y} width={m.w * w} height={m.h * h} rx={line * 2} fill="none" stroke={INK} strokeWidth={line} />
							{m.label ? words(m.label, x, y - font * 0.4) : null}
						</g>
					);
				}
				if (m.type === "circle") {
					const x = m.x * w, y = m.y * h, r = m.r * w;
					return (
						<g key={i} data-mark="circle">
							<circle cx={x} cy={y} r={r} fill="none" stroke={OUTLINE} strokeWidth={outline} />
							<circle cx={x} cy={y} r={r} fill="none" stroke={INK} strokeWidth={line} />
							{m.label ? words(m.label, x, y - r - font * 0.4, "middle") : null}
						</g>
					);
				}
				return <g key={i} data-mark="label">{words(m.text, m.x * w, m.y * h)}</g>;
			})}
		</>
	);
}

type ImageItem = Extract<TranscriptItem, { type: "image" }>;

/** One of the learner's pictures, with the tutor's marks over it. */
export function ImageCard({ item }: { item: ImageItem }) {
	if (item.gone) {
		return (
			<figure className="flex items-center gap-3 rounded-2xl border border-dashed border-input px-4 py-3 text-base text-muted-foreground">
				<ImageIcon className="size-4 shrink-0" aria-hidden="true" />
				This picture was removed.
			</figure>
		);
	}
	const w = item.width ?? 1000;
	const h = item.height ?? 750;
	const alt = item.caption ? `${item.caption}. ${item.name}` : item.name;
	return (
		<figure className="max-w-xl space-y-2">
			<div className="relative overflow-hidden rounded-2xl border border-border bg-secondary">
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={fileUrl(item.fileId)} alt={alt} width={w} height={h} className="block h-auto w-full" />
				{item.marks.length ? (
					<svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" aria-hidden="true" data-testid="marks">
						<Marks marks={item.marks} w={w} h={h} />
					</svg>
				) : null}
			</div>
			{item.caption ? <figcaption className="text-base text-muted-foreground">{item.caption}</figcaption> : null}
		</figure>
	);
}

// ------------------------------------------------------------------ background work

type WorkItem = Extract<TranscriptItem, { type: "work" }>;

export const STATUS_WORDS = { queued: "Waiting to start", running: "Working", done: "Ready", error: "Stopped" } as const;
export const KIND_WORDS = { research: "Research", visual: "Figure", demo: "Demonstration" } as const;

export function StatusLine({ status, activity }: { status: WorkItem["status"]; activity?: string }) {
	if (status === "done") return <Chip tone="success">{STATUS_WORDS.done}</Chip>;
	if (status === "error") return <Chip tone="warning">{STATUS_WORDS.error}</Chip>;
	return (
		<span role="status" className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
			<Spinner className="size-3.5" label={STATUS_WORDS[status]} />
			<span className="truncate">{activity || STATUS_WORDS[status]}</span>
		</span>
	);
}

function Figure({ item }: { item: WorkItem }) {
	const checked = item.svg ? checkSvg(item.svg) : null;
	if (!checked) return null;
	if (!checked.ok) return <p className="text-base text-muted-foreground">This figure could not be shown safely.</p>;
	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(checked.svg)}`} alt={item.notes ? `${item.title}. ${item.notes}` : item.title} className="mx-auto block h-auto max-h-96 w-full rounded-xl bg-white object-contain" />
	);
}

/** Research notes, a figure, or a demonstration, in a framed panel with a short heading. */
export function WorkCard({ item }: { item: WorkItem }) {
	const done = item.status === "done";
	return (
		<section aria-label={`${KIND_WORDS[item.kind]}: ${item.title}`} className="max-w-3xl space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
			<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
				<div className="min-w-0">
					<p className="text-sm text-muted-foreground">{KIND_WORDS[item.kind]}</p>
					<h3 className="font-display line-clamp-2 text-lg font-bold leading-snug">{item.title}</h3>
				</div>
				<StatusLine status={item.status} activity={item.activity} />
			</header>
			{item.status === "error" ? <p className="text-base text-muted-foreground">{item.error ?? "It stopped before it finished."} The lesson carries on without it.</p> : null}
			{done && item.kind === "research" && item.text ? (
				<details className="group">
					<summary className="flex min-h-10 cursor-pointer items-center text-base font-medium text-primary">Read the notes</summary>
					<Markdown className="max-w-[70ch] pt-2">{item.text}</Markdown>
				</details>
			) : null}
			{done && item.kind === "visual" ? <Figure item={item} /> : null}
			{done && item.kind === "demo" && item.html ? (
				<iframe
					title={item.title}
					sandbox={DEMO_SANDBOX}
					srcDoc={demoSrcdoc(item.html)}
					referrerPolicy="no-referrer"
					loading="lazy"
					className={cn("block h-96 w-full rounded-xl border border-border bg-white")}
				/>
			) : null}
			{done && item.kind !== "research" && item.notes ? <p className="max-w-[70ch] text-base text-muted-foreground">{item.notes}</p> : null}
		</section>
	);
}
