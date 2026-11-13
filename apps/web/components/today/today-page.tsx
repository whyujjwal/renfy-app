"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { ApiError } from "@renfy/client";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { CourseSectionView } from "@renfy/core/course";
import { sectionLabel } from "@renfy/core/course";
import { TopBarActions } from "@/components/shell";
import { Button, Spinner, Stage } from "@/components/ui";
import { useMe } from "@/lib/use-me";
import { LogDialog } from "@/components/log-dialog";
import { TodayBody } from "./today-body";
import { SureAsk, type Sure } from "./sure-ask";
import { describeStartError } from "./start-error";

type Purpose = "lesson" | "review" | "workout";

/** Today: the page a learner opens to. */
export function TodayPage() {
	const router = useRouter();
	const api = useApi();
	const qc = useQueryClient();
	const me = useMe();
	const today = useEndpoint("today");
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<{ message: string; notice: Notice | null } | null>(null);
	const [takeawayFor, setTakeawayFor] = useState<string | null>(null);
	const [logOpen, setLogOpen] = useState(false);
	/** A review waits here while the learner says how sure they are. */
	const [sureFor, setSureFor] = useState<{ courseId: string; section: CourseSectionView } | null>(null);

	const start = async (courseId: string, s: CourseSectionView, purpose: Purpose, sure?: Sure | null) => {
		setBusyId(s.id);
		setError(null);
		try {
			const { chatId } = await api.call("startChat", { body: { purpose, trackId: courseId, sectionKey: s.id, ...(sure ? { sure } : {}) } });
			router.push(`/chat/${chatId}`);
		} catch (err) {
			setError(describeStartError(err));
			setBusyId(null);
		}
	};

	// Marking done first asks for an optional takeaway; Save or Skip then ticks it.
	const saveDone = async (courseId: string, s: CourseSectionView, takeaway: string) => {
		setBusyId(s.id);
		setError(null);
		try {
			await api.call("updateSection", { params: { id: courseId, key: s.id }, body: { done: true, ...(takeaway ? { takeaway } : {}) } });
			setTakeawayFor(null);
			await Promise.all([qc.invalidateQueries({ queryKey: ["today"] }), qc.invalidateQueries({ queryKey: ["tracks"] })]);
		} catch (err) {
			setError({ message: err instanceof ApiError && err.status < 500 ? err.message : "That tick was not saved. Try again.", notice: null });
		} finally {
			setBusyId(null);
		}
	};

	return (
		<>
			<TopBarActions>
				<Button variant="secondary" data-testid="today-log" onClick={() => setLogOpen(true)}>
					<Plus />
					Log learning
				</Button>
			</TopBarActions>
			{today.data ? (
				<TodayBody
					view={today.data}
					name={me.data?.user.name ?? ""}
					budget={me.data?.budget ?? null}
					busyId={busyId}
					error={error?.notice ? null : (error?.message ?? null)}
					errorNotice={error?.notice ?? null}
					onStart={(courseId, s) => void start(courseId, s, "lesson")}
					onReview={(courseId, s) => setSureFor({ courseId, section: s })}
					onPractice={(courseId, s) => void start(courseId, s, "workout")}
					onMarkDone={(_courseId, s) => setTakeawayFor(s.id)}
					takeawayFor={takeawayFor}
					onSaveDone={(courseId, s, takeaway) => void saveDone(courseId, s, takeaway)}
				/>
			) : today.isError ? (
				<Stage
					title="Today could not load"
					action={
						<Button variant="glass" size="lg" onClick={() => void today.refetch()}>
							Try again
						</Button>
					}
				>
					Check your connection, then try again. Nothing you have done is lost.
				</Stage>
			) : (
				<div className="flex justify-center py-24" role="status" aria-label="Loading today">
					<Spinner className="size-6" />
				</div>
			)}
			<SureAsk
				open={sureFor !== null}
				title={sureFor ? sectionLabel(sureFor.section) : ""}
				onCancel={() => setSureFor(null)}
				onPick={(sure) => {
					const ask = sureFor;
					setSureFor(null);
					if (ask) void start(ask.courseId, ask.section, "review", sure);
				}}
			/>
			<LogDialog open={logOpen} onClose={() => setLogOpen(false)} />
		</>
	);
}
