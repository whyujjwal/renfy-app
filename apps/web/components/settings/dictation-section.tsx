"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { DICTATION_LANGUAGES } from "@renfy/core/dictation";
import { Button, Dialog, Field, Input, Spinner } from "@/components/ui";
import { useSaveWorkspace, useWorkspace } from "@/components/workspace/use-workspace";
import { errorText } from "./helpers";
import { Panel, Status } from "./ui";

const selectClass =
	"h-11 w-full max-w-sm rounded-[10px] border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px] md:h-10";

/** Dictation: the learner's own speech key (open to everyone) and the language they speak. */
export function DictationSection() {
	const view = useEndpoint("dictation");
	const prefs = useWorkspace();
	const saveKey = useMutation(useMutate("saveDictationKey", { invalidates: ["dictation"] }));
	const removeKey = useMutation(useMutate("deleteDictationKey", { invalidates: ["dictation"] }));
	const lang = useSaveWorkspace();
	const [key, setKey] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [confirm, setConfirm] = useState(false);

	if (view.isPending) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" label="Loading dictation settings" />
			</div>
		);
	}
	const saved = view.data?.saved === true;

	async function save() {
		setError(null);
		try {
			await saveKey.mutateAsync({ body: { key: key.trim() } });
			setKey("");
		} catch (e) {
			setError(errorText(e, "We could not save that key. Please try again."));
		}
	}

	async function remove() {
		setConfirm(false);
		setError(null);
		try {
			await removeKey.mutateAsync({});
		} catch (e) {
			setError(errorText(e, "We could not remove the key. Please try again."));
		}
	}

	return (
		<div className="space-y-4">
			<Panel title="Speech key" intro="Dictation lets you speak instead of type. It uses your own Deepgram key, so it works for everyone and costs Renfy nothing.">
				{saved ? (
					<div className="space-y-3">
						<p className="font-mono text-base" aria-label="Saved key">
							<span aria-hidden="true">{"•".repeat(12)}</span> <span>Key ending in {view.data?.last4}</span>
						</p>
						<p className="text-sm text-muted-foreground">Your key is stored encrypted. It is never shown again, and it never reaches your browser. Renfy asks Deepgram for a five minute token each time you dictate.</p>
						<Button variant="secondary" disabled={removeKey.isPending} onClick={() => setConfirm(true)}>
							Remove key
						</Button>
					</div>
				) : (
					<form
						className="space-y-3"
						onSubmit={(e) => {
							e.preventDefault();
							if (key.trim()) void save();
						}}
					>
						<Field label="Deepgram key" hint="Make a key in the Deepgram console with Member permission, then paste it here. Renfy checks it, then stores it encrypted.">
							{(props) => <Input {...props} type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} className="max-w-md" />}
						</Field>
						<Button type="submit" disabled={saveKey.isPending || key.trim().length === 0}>
							{saveKey.isPending ? "Saving" : "Save key"}
						</Button>
					</form>
				)}
				{error ? (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				) : null}
			</Panel>

			<Panel title="Language" intro="The language you speak when you dictate.">
				<div className="space-y-1.5">
					<label htmlFor="dictation-language" className="block text-base font-medium">
						Language
					</label>
					<select id="dictation-language" value={prefs?.dictationLanguage ?? view.data?.language ?? "en"} disabled={lang.busy} onChange={(e) => void lang.save({ dictationLanguage: e.target.value })} className={selectClass}>
						{DICTATION_LANGUAGES.map((l) => (
							<option key={l.code} value={l.code}>
								{l.label}
							</option>
						))}
					</select>
					<p className="text-sm text-muted-foreground">Pick Multilingual if you switch between languages while you speak.</p>
				</div>
				<Status saved={lang.saved} error={lang.error} />
			</Panel>

			<Dialog open={confirm} onClose={() => setConfirm(false)} title="Remove your speech key?" description="Dictation stops working until you save a key again. You can add the same key back at any time.">
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setConfirm(false)}>
						Cancel
					</Button>
					<Button variant="destructive" onClick={() => void remove()}>
						Remove key
					</Button>
				</div>
			</Dialog>
		</div>
	);
}
