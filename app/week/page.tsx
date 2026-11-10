import { WeekReviewPage } from "@/components/week-review-view";
import { weekReview } from "@/src/server";

// Re-read on every visit: study, takeaways and the reflection change between visits.
export const dynamic = "force-dynamic";

/** /week, or /week?of=2026-11-09 for the week holding that day. */
export default async function WeekRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const query = await searchParams;
	const of = typeof query.of === "string" ? query.of : undefined;
	const review = weekReview(of);
	// A new `key` per week: the reflection box starts from that week's saved text.
	return <WeekReviewPage key={review.weekStart} initial={review} />;
}
