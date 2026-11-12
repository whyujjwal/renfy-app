import { agoLabel } from "@renfy/core/sessions";
import type { BackgroundJob, WorkStatus } from "@renfy/core/teaching";

export const BACKGROUND_INTRO = "Research, figures and demonstrations the tutor makes while you learn, and tracks being planned for you.";
export const BACKGROUND_EMPTY = "When the tutor looks something up, draws a figure or builds a demonstration during a session, it shows here.";
export const STOP_BODY = "The tutor carries on without it. You cannot undo this.";
/** Demonstrations are pages written by the tutor. The phone does not show them. */
export const DEMO_LINE = "This is an interactive demonstration. It opens on the web.";

const STATE_LABEL: Record<WorkStatus, string> = { queued: "Waiting to start", running: "Working", done: "Done", error: "Stopped" };

export type OpenTarget = { kind: "chat" | "track" | "design"; id: string };

export interface JobRow {
	id: string;
	title: string;
	meta: string;
	state: "working" | "done" | "failed";
	stateLabel: string;
	activity: string | null;
	error: string | null;
	notes: string | null;
	summary: string | null;
	webOnly: string | null;
	open: { label: string; target: OpenTarget } | null;
	stoppable: boolean;
}

export function jobRows(jobs: readonly BackgroundJob[], now: Date): JobRow[] {
	return jobs.map((j) => {
		const demo = j.kind === "demo";
		const live = j.status === "queued" || j.status === "running";
		const open: JobRow["open"] = j.chatId
			? { label: "Open the session", target: { kind: "chat", id: j.chatId } }
			: j.trackId
				? { label: "Open the track", target: { kind: "track", id: j.trackId } }
				: j.designId
					? { label: "Open the plan on the web", target: { kind: "design", id: j.designId } }
					: null;
		return {
			id: j.id,
			title: j.title,
			meta: `${j.label}, started ${agoLabel(j.createdAt, now)}`,
			state: j.status === "done" ? "done" : j.status === "error" ? "failed" : "working",
			stateLabel: STATE_LABEL[j.status],
			activity: live ? j.activity : null,
			error: j.status === "error" ? j.error : null,
			notes: !demo && j.status === "done" && j.text ? j.text : null,
			summary: !demo && j.status === "done" && !j.text ? j.summary : null,
			webOnly: demo ? DEMO_LINE : null,
			open,
			stoppable: !!j.chatId && live,
		};
	});
}

/** How often to ask again: only while something is still working. */
export function pollMs(jobs: readonly BackgroundJob[] | undefined): number | false {
	return jobs?.some((j) => j.status === "queued" || j.status === "running") ? 3000 : false;
}
