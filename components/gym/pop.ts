/**
 * THE POP, ONCE (Renfy coach): the rack plays a finished set's tick popping in
 * when the learner arrives on Today straight from a finish. It must play once
 * per arrival: a later rebuild of the scene (the sets changed, a resize) shows
 * an ordinary done piece. `spent` remembers which slots have popped.
 */
export function claimPops(slots: readonly { pop?: boolean }[], spent: Set<number>): number[] {
	const now: number[] = [];
	slots.forEach((slot, i) => {
		if (slot.pop && !spent.has(i)) {
			spent.add(i);
			now.push(i);
		}
	});
	return now;
}
