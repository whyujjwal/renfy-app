import type { ChatView, ResOf, TranscriptItem, TurnInput, TutorStreamEvent } from "@renfy/core/contract";

export type { ChatView, TranscriptItem, TurnInput, TutorStreamEvent };

/** The part of the Today answer the lesson bar reads. */
export type TodayViewLike = Pick<ResOf<"today">, "workout">;
