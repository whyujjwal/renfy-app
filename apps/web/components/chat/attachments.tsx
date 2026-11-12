"use client";

/**
 * Bringing files into a message: the paperclip, drag and drop, and the tray of what is attached.
 * Each file uploads at once with a progress bar and can be taken off again. The message goes only
 * when every file has finished uploading.
 */
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { FileText, Paperclip, SendHorizontal, X } from "lucide-react";
import { useApi } from "@renfy/client/react";
import { joinDictation } from "@renfy/core/dictation";
import type { TurnImage } from "@renfy/core/plugins";
import { DictateButton } from "@/components/workspace/dictate-button";
import { FILE_LIMITS, IMAGE_TYPES, PDF_TYPE, type FileKind, type FileView } from "@renfy/core/teaching";
import { cn } from "@/lib/cn";
import { hasInk } from "@/lib/drawing";
import { Button, ProgressBar, Textarea } from "@/components/ui";
import { DrawButton, DrawingPad, useDrawing } from "./drawing-pad";

export interface Attachment {
	key: string;
	name: string;
	kind: FileKind;
	/** A local picture to show while and after it uploads. */
	preview: string | null;
	/** 0 to 1 */
	progress: number;
	file: FileView | null;
	error: string | null;
}

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

/** Why a file cannot be attached, in a line that says what to do; null when it can. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
	const image = (IMAGE_TYPES as readonly string[]).includes(file.type);
	const pdf = file.type === PDF_TYPE || /\.pdf$/i.test(file.name);
	if (!image && !pdf) return `${file.name} is not a picture or a PDF. Choose a PNG, JPEG, GIF, WebP or PDF file.`;
	const limit = pdf && !image ? FILE_LIMITS.pdfBytes : FILE_LIMITS.imageBytes;
	if (file.size > limit) return `${file.name} is over ${mb(limit)}. Choose a smaller one.`;
	if (file.size === 0) return `${file.name} is empty. Choose another file.`;
	return null;
}

export function useAttachments() {
	const api = useApi();
	const [items, setItems] = useState<Attachment[]>([]);
	const [problem, setProblem] = useState<string | null>(null);
	const controllers = useRef(new Map<string, AbortController>());
	const itemsRef = useRef(items);
	itemsRef.current = items;

	const patch = useCallback((key: string, change: Partial<Attachment>) => setItems((cur) => cur.map((a) => (a.key === key ? { ...a, ...change } : a))), []);

	const add = useCallback(
		(picked: File[]) => {
			setProblem(null);
			let room = FILE_LIMITS.perMessage - itemsRef.current.length;
			for (const file of picked) {
				const why = fileProblem(file);
				if (why) {
					setProblem(why);
					continue;
				}
				if (room <= 0) {
					setProblem(`You can attach up to ${FILE_LIMITS.perMessage} files to one message.`);
					break;
				}
				room -= 1;
				const key = crypto.randomUUID();
				const image = (IMAGE_TYPES as readonly string[]).includes(file.type);
				const preview = image && typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null;
				const ctl = new AbortController();
				controllers.current.set(key, ctl);
				setItems((cur) => [...cur, { key, name: file.name, kind: image ? "image" : "pdf", preview, progress: 0, file: null, error: null }]);
				api
					.uploadFile(file, { signal: ctl.signal, onProgress: (p) => patch(key, { progress: p }) })
					.then((stored) => patch(key, { file: stored, progress: 1 }))
					.catch((e: unknown) => {
						if (ctl.signal.aborted) return;
						patch(key, { error: e instanceof Error && e.message ? e.message : "The upload failed. Try again." });
					})
					.finally(() => controllers.current.delete(key));
			}
		},
		[api, patch],
	);

	const remove = useCallback(
		(key: string) => {
			const gone = itemsRef.current.find((a) => a.key === key);
			controllers.current.get(key)?.abort();
			controllers.current.delete(key);
			if (gone?.preview && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(gone.preview);
			setItems((cur) => cur.filter((a) => a.key !== key));
			setProblem(null);
			if (gone?.file) void api.call("deleteFile", { params: { id: gone.file.id } }).catch(() => undefined);
		},
		[api],
	);

	const clear = useCallback(() => {
		for (const a of itemsRef.current) if (a.preview && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(a.preview);
		setItems([]);
		setProblem(null);
	}, []);

	useEffect(() => {
		const map = controllers.current;
		return () => map.forEach((c) => c.abort());
	}, []);

	const uploading = items.some((a) => !a.file && !a.error);
	const failed = items.some((a) => a.error);
	return { items, problem, add, remove, clear, uploading, failed, fileIds: items.flatMap((a) => (a.file ? [a.file.id] : [])) };
}

function Tile({ a, onRemove }: { a: Attachment; onRemove: () => void }) {
	const pending = !a.file && !a.error;
	return (
		<li className="relative w-24">
			<div className={cn("flex h-16 w-24 items-center justify-center overflow-hidden rounded-xl border bg-secondary", a.error ? "border-destructive" : "border-border")}>
				{a.preview ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={a.preview} alt="" className={cn("size-full object-cover", pending && "opacity-60")} />
				) : (
					<FileText className="size-6 text-muted-foreground" aria-hidden="true" />
				)}
			</div>
			<button
				type="button"
				onClick={onRemove}
				aria-label={`Remove ${a.name}`}
				title={`Remove ${a.name}`}
				className="absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-6"
			>
				<X className="size-3.5" aria-hidden="true" />
			</button>
			<p className="mt-1 truncate text-sm text-muted-foreground" title={a.name}>
				{a.name}
			</p>
			{pending ? <ProgressBar value={a.progress * 100} label={`Uploading ${a.name}`} className="mt-1" /> : null}
			{a.error ? (
				<p role="alert" className="mt-1 text-sm text-destructive">
					{a.error}
				</p>
			) : null}
		</li>
	);
}

/** The message box with a paperclip and a tray for what is attached. Files can also be dropped on it. */
export function AttachComposer({
	disabled,
	busyLabel,
	onSend,
	footer,
}: {
	disabled: boolean;
	busyLabel?: string | null;
	onSend: (text: string, fileIds: string[], images?: TurnImage[]) => void;
	footer?: ReactNode;
}) {
	const att = useAttachments();
	const drawing = useDrawing();
	const [text, setText] = useState("");
	const [over, setOver] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const field = useRef<HTMLSpanElement>(null);
	const id = useId();
	const hasWords = text.trim().length > 0;
	const canSend = !disabled && !att.uploading && !att.failed && (hasWords || att.fileIds.length > 0 || hasInk(drawing.strokes));

	function send() {
		if (!canSend) return;
		const images = drawing.images();
		const words = text.trim() || (images.length && !att.fileIds.length ? "Here is my drawing." : "");
		const ids = att.fileIds;
		setText("");
		att.clear();
		drawing.clear();
		if (images.length) onSend(words, ids, images);
		else onSend(words, ids);
		field.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus();
	}

	function drop(e: DragEvent) {
		e.preventDefault();
		setOver(false);
		if (disabled) return;
		att.add(Array.from(e.dataTransfer.files));
	}

	return (
		<form
			className={cn("space-y-2 rounded-2xl transition-shadow", over && "ring-2 ring-primary/40")}
			onSubmit={(e) => {
				e.preventDefault();
				send();
			}}
			onDragOver={(e) => {
				if (!Array.from(e.dataTransfer.types).includes("Files")) return;
				e.preventDefault();
				setOver(true);
			}}
			onDragLeave={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
			}}
			onDrop={drop}
		>
			{att.items.length ? (
				<ul aria-label="Attached files" className="flex flex-wrap gap-3 pt-2">
					{att.items.map((a) => (
						<Tile key={a.key} a={a} onRemove={() => att.remove(a.key)} />
					))}
				</ul>
			) : null}
			<label className="block text-base font-medium">
				Message the tutor
				<span ref={field} className="mt-1.5 block">
					<Textarea
						className="max-h-48 min-h-12 font-normal"
						rows={2}
						value={text}
						maxLength={8000}
						placeholder={over ? "Drop a file to attach it" : (busyLabel ?? "Ask a question, or say what you think.")}
						onChange={(e) => setText(e.target.value)}
						onPaste={(e) => {
							const files = Array.from(e.clipboardData.files);
							if (files.length) {
								e.preventDefault();
								att.add(files);
							}
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
								e.preventDefault();
								send();
							}
						}}
					/>
				</span>
			</label>
			{att.problem ? (
				<p role="alert" className="text-sm text-destructive">
					{att.problem}
				</p>
			) : null}
			{drawing.open ? <DrawingPad drawing={drawing} /> : null}
			<div className="flex items-center justify-between gap-3">
				<div className="flex min-w-0 items-center gap-2">
					<input
						ref={input}
						id={`${id}-file`}
						type="file"
						multiple
						className="sr-only"
						tabIndex={-1}
						aria-label="Choose files to attach"
						accept={[...IMAGE_TYPES, PDF_TYPE].join(",")}
						onChange={(e) => {
							att.add(Array.from(e.target.files ?? []));
							e.target.value = "";
						}}
					/>
					<Button variant="ghost" size="sm" disabled={disabled} aria-label="Attach a picture or PDF" title="Attach a picture or PDF" onClick={() => input.current?.click()}>
						<Paperclip aria-hidden="true" />
						<span className="max-sm:hidden">Attach</span>
					</Button>
					<DrawButton drawing={drawing} disabled={disabled} />
					<DictateButton disabled={disabled} onText={(spoken) => setText((cur) => joinDictation(cur, spoken))} />
					<span className="hidden truncate text-sm text-muted-foreground sm:inline">Enter sends. Shift and Enter starts a new line.</span>
				</div>
				<Button type="submit" disabled={!canSend}>
					<SendHorizontal aria-hidden="true" />
					Send
				</Button>
			</div>
			{footer}
		</form>
	);
}
