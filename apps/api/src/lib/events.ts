import { events, type Db } from "@renfy/db";
import type { Platform } from "@renfy/core/contract";

/** The product analytics the admin app reads. Written by the server at meaningful moments. */
export type EventName =
	| "signed_up"
	| "email_confirmed"
	| "onboarding_completed"
	| "track_added"
	| "set_started"
	| "lesson_started"
	| "section_finished"
	| "practice_solved"
	| "review_answered"
	| "recall_completed"
	| "takeaway_written"
	| "day_completed"
	| "track_shared"
	| "track_share_withdrawn"
	| "community_track_added"
	| "community_track_reported"
	| "community_track_approved"
	| "community_track_rejected"
	| "community_track_taken_down"
	| "profile_published"
	| "plan_changed"
	| "checkout_completed"
	| "budget_paused"
	| "account_deleted";

export interface TrackedEvent {
	userId?: string | null;
	name: EventName;
	props?: Record<string, unknown>;
	platform?: Platform | "server";
}

/** Record an event. Never throws: analytics must not break a request. */
export async function track(db: Db, e: TrackedEvent): Promise<void> {
	try {
		await db.insert(events).values({ userId: e.userId ?? null, name: e.name, props: e.props ?? {}, platform: e.platform ?? "server" });
	} catch (err) {
		console.error(`[events] could not record ${e.name}:`, err instanceof Error ? err.message : err);
	}
}
