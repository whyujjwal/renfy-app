"use client";

import { useId, useState } from "react";
import type { GraphImportBody } from "@renfy/core/contract";
import { Button, Dialog, Field, Input, Textarea } from "@/components/ui";

const MAX = 200_000;
const OK_TYPE = /\.(txt|md|markdown|text)$/i;

/** Add notes to the graph: paste them, or choose a text or Markdown file. The notes are read in the background. */
export function NotesImport({ open, onClose, onImport, busy, error }: { open: boolean; onClose: () => void; onImport: (body: Required<Pick<GraphImportBody, "kind" | "text">> & { title: string }) => void; busy: boolean; error: string | null }) {
	const [title, setTitle] = useState("");
	const [text, setText] = useState("");
	const [kind, setKind] = useState<"paste" | "file">("paste");
	const [problem, setProblem] = useState<string | null>(null);
	const fileId = useId();

	async function choose(file: File | undefined) {
		if (!file) return;
		if (!OK_TYPE.test(file.name) && !file.type.startsWith("text/")) {
			setProblem("That file is not text. Choose a text or Markdown file.");
			return;
		}
		const content = await file.text();
		setProblem(null);
		setText(content);
		setKind("file");
		setTitle((t) => t || file.name.replace(/\.[^.]+$/, ""));
	}

	function submit() {
		if (busy) return;
		if (text.trim().length < 20) {
			setProblem("Paste some notes first. They need at least a sentence.");
			return;
		}
		if (text.length > MAX) {
			setProblem("These notes are too long. Import them in parts.");
			return;
		}
		setProblem(null);
		onImport({ title: title.trim(), kind, text });
	}

	const shown = problem ?? error;
	return (
		<Dialog open={open} onClose={onClose} title="Add notes to your graph" description="Renfy reads them in the background and adds the ideas it finds. The text itself is not kept.">
			<form
				className="space-y-4"
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				<Field label="Title">{(p) => <Input {...p} value={title} maxLength={120} placeholder="Week 3 physics notes" onChange={(e) => setTitle(e.target.value)} />}</Field>
				<Field label="Notes">
					{(p) => (
						<Textarea
							{...p}
							rows={8}
							value={text}
							placeholder="Paste your notes here"
							onChange={(e) => {
								setText(e.target.value);
								setKind("paste");
							}}
						/>
					)}
				</Field>
				<div className="space-y-1.5">
					<label htmlFor={fileId} className="block text-base font-medium">
						Or choose a text or Markdown file
					</label>
					<input id={fileId} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={(e) => void choose(e.target.files?.[0])} className="block min-h-10 w-full text-base file:mr-3 file:h-9 file:rounded-[10px] file:border file:border-input file:bg-card file:px-4 file:text-base" />
				</div>
				{shown ? (
					<p role="alert" className="text-base text-destructive">
						{shown}
					</p>
				) : null}
				<div className="flex justify-end gap-2">
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button type="submit" disabled={busy}>
						{busy ? "Adding" : "Add to graph"}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}
