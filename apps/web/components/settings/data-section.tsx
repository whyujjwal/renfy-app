"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useApi } from "@renfy/client/react";
import { Button } from "@/components/ui";
import { downloadText, errorText } from "./helpers";
import { Panel } from "./ui";

export function DataSection() {
	const api = useApi();
	const [busy, setBusy] = useState<"json" | "notes" | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function run(kind: "json" | "notes") {
		setBusy(kind);
		setError(null);
		try {
			if (kind === "json") {
				const data = await api.call("exportData");
				downloadText("renfy-data.json", JSON.stringify(data, null, 2), "application/json");
			} else {
				const text = await api.call("notebookMarkdown");
				downloadText("renfy-notebook.md", typeof text === "string" ? text : String(text), "text/markdown");
			}
		} catch (e) {
			setError(errorText(e, "The download did not work. Please try again."));
		} finally {
			setBusy(null);
		}
	}

	return (
		<Panel title="Your data" intro="It is yours. Take a copy whenever you like.">
			<div className="space-y-5">
				<div>
					<h3 className="text-lg font-semibold">Everything, as one file</h3>
					<p className="mt-1 text-base text-muted-foreground">
						Your tracks, progress, sessions, takeaways, cards, knowledge graph and settings, as a JSON file. Pictures and PDFs you attached are listed by name; the files themselves are not in it.
					</p>
					<Button variant="secondary" className="mt-3" disabled={busy !== null} onClick={() => void run("json")}>
						<Download /> {busy === "json" ? "Preparing" : "Download my data"}
					</Button>
				</div>
				<div className="border-t border-border pt-5">
					<h3 className="text-lg font-semibold">Your notebook</h3>
					<p className="mt-1 text-base text-muted-foreground">Every takeaway you have written, as a Markdown file you can open anywhere.</p>
					<Button variant="secondary" className="mt-3" disabled={busy !== null} onClick={() => void run("notes")}>
						<Download /> {busy === "notes" ? "Preparing" : "Download my notebook"}
					</Button>
				</div>
				{error ? (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				) : null}
			</div>
		</Panel>
	);
}
