"use client";

/**
 * Sharing a track with the community, from the track's own page: what the track's state is, a dialog to
 * share it (with what becomes visible said plainly), and a confirm before withdrawing. Everything a learner
 * wrote is shown as plain text. ShareBody is props in, markup out.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { DESCRIPTION_MAX, DESCRIPTION_MIN, SHARE_DISCLOSURE, authorLine, checkDescription, shareState, type OwnShare, type TrackShareInfo } from "@renfy/core/community";
import { Button, Chip, Dialog, Field, Textarea } from "@/components/ui";
import { messageOf } from "./track-utils";

const sectionTitle = "font-display text-xl font-bold leading-tight";

/** The state of one share: a label, one calm sentence, and the owner's reason when there is one. */
export function ShareStateLine({ share }: { share: OwnShare }) {
	const state = shareState(share);
	return (
		<div className="space-y-1.5">
			<Chip tone={state.tone === "success" ? "success" : state.tone === "warning" ? "warning" : "neutral"}>{state.label}</Chip>
			<p className="text-base text-muted-foreground">{state.line}</p>
		</div>
	);
}

export function WithdrawDialog({ open, title, busy, error, onConfirm, onCancel }: { open: boolean; title: string; busy: boolean; error?: string | null; onConfirm: () => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="Withdraw this track" description={`"${title}" will no longer be shown to other learners. Learners who already added it keep their copy. You can share it again later.`}>
			{error ? (
				<p role="alert" className="mb-3 text-base text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-wrap justify-end gap-2">
				<Button variant="ghost" disabled={busy} onClick={onCancel}>
					Keep it shared
				</Button>
				<Button variant="destructive" disabled={busy} onClick={onConfirm}>
					{busy ? "Withdrawing" : "Withdraw"}
				</Button>
			</div>
		</Dialog>
	);
}

export function ShareDialog({ open, busy, error, initial = "", onShare, onCancel }: { open: boolean; busy: boolean; error: string | null; initial?: string; onShare: (description: string) => void; onCancel: () => void }) {
	const [text, setText] = useState(initial);
	const checked = checkDescription(text);
	const length = text.trim().length;
	const hint = length === 0 ? `Who is it for and what does it cover? ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX} characters.` : `${length} of ${DESCRIPTION_MAX} characters${length < DESCRIPTION_MIN ? `, at least ${DESCRIPTION_MIN}` : ""}.`;
	return (
		<Dialog open={open} onClose={busy ? () => {} : onCancel} title="Share with the community" description={SHARE_DISCLOSURE}>
			<form
				className="space-y-4"
				onSubmit={(e) => {
					e.preventDefault();
					if (checked.ok && !busy) onShare(checked.text);
				}}
			>
				<Field label="Describe this track" hint={hint}>
					{(p) => <Textarea {...p} data-autofocus="" rows={5} value={text} maxLength={DESCRIPTION_MAX * 2} disabled={busy} onChange={(e) => setText(e.target.value)} />}
				</Field>
				{error ? (
					<p role="alert" className="text-base text-destructive">
						{error}
					</p>
				) : null}
				<div className="flex flex-wrap justify-end gap-2">
					<Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
						Cancel
					</Button>
					<Button type="submit" disabled={busy || !checked.ok}>
						{busy ? "Sharing" : "Share with the community"}
					</Button>
				</div>
			</form>
		</Dialog>
	);
}

export interface ShareBodyProps {
	info: TrackShareInfo;
	/** Show why a track cannot be shared, as well as when it can. False for a curated track, which is never the learner's to share. */
	explain: boolean;
	/** Set after a share was sent, until the learner does something else. */
	sent: boolean;
	onShare: () => void;
	onWithdraw: () => void;
}

/** What the track page says about sharing: where the track came from, its share, or how to share it. */
export function ShareBody({ info, explain, sent, onShare, onWithdraw }: ShareBodyProps) {
	if (info.from) {
		return (
			<section aria-label="Where this track came from">
				<h2 className={sectionTitle}>From the community</h2>
				<p className="mt-1.5 text-base text-muted-foreground">From the community, {authorLine(info.from.by)}. It is your own copy now, so your progress is yours alone.</p>
			</section>
		);
	}
	const share = info.share;
	const state = share ? shareState(share) : null;
	if (!share && !info.canShare.ok && !explain) return null;
	return (
		<section aria-label="Share with the community">
			<h2 className={sectionTitle}>Share with the community</h2>
			{share ? (
				<div className="mt-3 space-y-3">
					<ShareStateLine share={share} />
					{/* Right after sharing, the state line above already says "Sent for review": announce it, do not print it twice. */}
					{sent ? (
						<p role="status" className="sr-only">
							Sent for review.
						</p>
					) : null}
					<div className="flex flex-wrap items-center gap-2">
						{info.canShare.ok && share.status !== "pending" ? (
							<Button variant="secondary" onClick={onShare}>
								{share.status === "approved" ? "Send a new version" : "Share again"}
							</Button>
						) : null}
						{state?.canWithdraw ? (
							<Button variant="ghost" onClick={onWithdraw}>
								Withdraw
							</Button>
						) : null}
					</div>
					{!info.canShare.ok && share.status !== "pending" ? <p className="text-sm text-muted-foreground">{info.canShare.reason}</p> : null}
				</div>
			) : info.canShare.ok ? (
				<div className="mt-3 space-y-3">
					<p className="text-base text-muted-foreground">Planned something other learners could use? Share it, and they can add their own copy once it is approved.</p>
					<Button variant="secondary" onClick={onShare}>
						Share with the community
					</Button>
				</div>
			) : (
				<p className="mt-1.5 text-base text-muted-foreground">{info.canShare.reason}</p>
			)}
		</section>
	);
}

/** The share panel for one track, with its dialogs. */
export function SharePanel({ trackId, explain }: { trackId: string; explain: boolean }) {
	const query = useEndpoint("trackShare", { params: { id: trackId } });
	const share = useMutation(useMutate("shareTrack", { invalidates: ["trackShare", "mySharedTracks", "tracks"] }));
	const withdraw = useMutation(useMutate("withdrawShare", { invalidates: ["trackShare", "mySharedTracks", "tracks"] }));
	const [dialog, setDialog] = useState<"share" | "withdraw" | null>(null);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (query.isPending) return null;
	if (query.isError || !query.data) {
		return (
			<section aria-label="Share with the community">
				<h2 className={sectionTitle}>Share with the community</h2>
				<p className="mt-1.5 text-base text-muted-foreground">This did not load.</p>
				<Button className="mt-3" variant="secondary" onClick={() => void query.refetch()}>
					Try again
				</Button>
			</section>
		);
	}
	const info = query.data;
	const close = () => {
		setDialog(null);
		setError(null);
	};
	return (
		<>
			<ShareBody
				info={info}
				explain={explain}
				sent={sent}
				onShare={() => {
					setSent(false);
					setDialog("share");
				}}
				onWithdraw={() => {
					setSent(false);
					setDialog("withdraw");
				}}
			/>
			{dialog === "share" ? (
				<ShareDialog
					open
					busy={share.isPending}
					error={error}
					initial={info.share?.description ?? ""}
					onCancel={close}
					onShare={(description) => {
						setError(null);
						share.mutate(
							{ params: { id: trackId }, body: { description } },
							{
								onSuccess: () => {
									close();
									setSent(true);
								},
								onError: (err) => setError(messageOf(err, "That did not send. Check your connection and try again.")),
							},
						);
					}}
				/>
			) : null}
			{dialog === "withdraw" && info.share ? (
				<WithdrawDialog
					open
					title={info.share.title}
					busy={withdraw.isPending}
					error={error}
					onCancel={close}
					onConfirm={() => {
						setError(null);
						withdraw.mutate(
							{ params: { id: info.share!.id } },
							{ onSuccess: close, onError: (err) => setError(messageOf(err, "That did not work. Try again.")) },
						);
					}}
				/>
			) : null}
		</>
	);
}
