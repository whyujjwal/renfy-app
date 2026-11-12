import { describe, expect, it } from "vitest";
import { formatTokens, priceLabel, usageLines } from "@/components/models/format";

describe("model formats", () => {
	it("shortens token counts", () => {
		expect(formatTokens(950)).toBe("950");
		expect(formatTokens(12_400)).toBe("12.4k");
		expect(formatTokens(1_000_000)).toBe("1M");
	});
	it("says when there is no price instead of showing zero", () => {
		expect(priceLabel(null)).toBe("Price not known");
		expect(priceLabel({ input: 2, output: 10 })).toBe("$2 in, $10 out per million");
		expect(priceLabel({ input: 0.1, output: 0.5 })).toBe("$0.10 in, $0.50 out per million");
	});
	const base = { calls: 2, inputTokens: 8200, outputTokens: 1100, cacheReadTokens: 0, lastContextTokens: 12_400, contextWindow: 1_000_000, usd: null, partlyUnpriced: true };
	it("words the meter", () => {
		expect(usageLines(base)).toEqual({ context: "12.4k of 1M read", spent: "8.2k in, 1.1k out. Price not known" });
		expect(usageLines({ ...base, usd: 0.04, partlyUnpriced: false }).spent).toBe("$0.04 spent in this chat");
		expect(usageLines({ ...base, usd: 0.004, partlyUnpriced: false }).spent).toBe("under $0.01 spent in this chat");
		expect(usageLines({ ...base, calls: 0, lastContextTokens: null }).spent).toBe("Nothing spent in this chat");
	});
});
