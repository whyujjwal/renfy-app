export const RANGES = [7, 30, 90, 365] as const;
export type RangeDays = (typeof RANGES)[number];

/** Parse ?days= into one of the allowed ranges (default 30). */
export function parseDays(value: string | null | undefined): RangeDays {
	const n = Number(value);
	return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}
