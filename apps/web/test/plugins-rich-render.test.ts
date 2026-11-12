import { describe, expect, it } from "vitest";
import { checkRichSource } from "@/lib/rich-render";

describe("checking a block before it is drawn", () => {
	it("accepts one molecule and a complete tune", () => {
		expect(checkRichSource("smiles", "CC(=O)O")).toBeNull();
		expect(checkRichSource("abc", "X:1\nT:Scale\nM:4/4\nL:1/4\nK:C\nCDEF|")).toBeNull();
	});
	it("says plainly what is wrong", () => {
		expect(checkRichSource("smiles", "  ")).toMatch(/empty/);
		expect(checkRichSource("smiles", "CCO CCN")).toMatch(/one molecule/);
		expect(checkRichSource("smiles", "CC>>CO")).toMatch(/one molecule/);
		expect(checkRichSource("abc", "X:1\nK:C\nCDEF")).toMatch(/X:, M:, L: and K:/);
		expect(checkRichSource("abc", "X:1\nM:4/4\nL:1/4\nK:C\nC|\nX:2\nM:4/4\nL:1/4\nK:C\nD|")).toMatch(/one tune/);
		expect(checkRichSource("smiles", "C".repeat(3000))).toMatch(/too long/);
	});
});
