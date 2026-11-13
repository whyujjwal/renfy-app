import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button, PageLoading, Stage } from "@/components/ui";

afterEach(cleanup);

describe("Stage", () => {
	it("is a band of ribbed glass with the title as the page's h1, a sentence and an action", () => {
		render(
			<Stage title="Your tracks" action={<Button variant="glass">Plan a track</Button>}>
				Everything you are learning.
			</Stage>,
		);
		const h1 = screen.getByRole("heading", { level: 1, name: "Your tracks" });
		expect(h1.closest(".rf-glass")).toBeTruthy();
		expect(h1.closest(".rf-glass")?.getAttribute("data-field")).toBe("band");
		expect(screen.getByText("Everything you are learning.")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Plan a track" })).toBeTruthy();
		expect(document.querySelectorAll(".rf-rib").length).toBeGreaterThan(0);
	});
	it("title and sentence take the glass text colour, not white", () => {
		render(<Stage title="Your tracks">Everything you are learning.</Stage>);
		for (const el of [screen.getByRole("heading", { level: 1 }), screen.getByText("Everything you are learning.")]) {
			expect(el.className).not.toContain("text-white");
			expect(el.className).toContain("text-[var(--rf-on-glass)]");
		}
	});
	it("wraps the action under the text instead of squeezing the text, and caps the sentence column", () => {
		render(
			<Stage title="Your week" action={<><Button variant="glass">One</Button><Button variant="glass">Two</Button></>}>
				A sentence.
			</Stage>,
		);
		const text = screen.getByRole("heading", { level: 1 }).parentElement!;
		const row = text.parentElement!;
		expect(row.className).toContain("sm:flex-wrap");
		expect(text.className).toContain("sm:flex-[1_1_20rem]");
		expect(text.className).toContain("sm:max-w-[min(36rem,55%)]");
		const action = screen.getByRole("button", { name: "One" }).parentElement!;
		expect(action.className).not.toContain("shrink-0");
	});
	it("no longer draws equipment", () => {
		render(<Stage title="Cards" />);
		expect(document.querySelector(".rf-stage")).toBeNull();
	});
	it("a glass button is a white pill with navy text", () => {
		render(<Button variant="glass">Go</Button>);
		const cls = screen.getByRole("button", { name: "Go" }).className;
		expect(cls).toContain("bg-white");
		expect(cls).toContain("text-[#062c40]");
		expect(cls).toContain("rounded-full");
		// The focus ring follows the glass text colour (white, or the flat glass's own).
		expect(cls).toContain("focus-visible:outline-[var(--rf-on-glass)]");
		expect(cls).not.toContain("focus-visible:outline-white");
	});
	it("PageLoading shows the same glass band", () => {
		render(<PageLoading title="Cards" label="Loading your cards" />);
		expect(screen.getByRole("heading", { level: 1, name: "Cards" }).closest(".rf-glass")).toBeTruthy();
	});
});
