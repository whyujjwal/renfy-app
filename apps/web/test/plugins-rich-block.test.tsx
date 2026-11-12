import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Markdown } from "@/components/ui";

const draw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rich-render", async (orig) => ({ ...(await orig<typeof import("@/lib/rich-render")>()), renderRich: draw }));
afterEach(() => {
	cleanup();
	draw.mockReset();
});

const fence = (lang: string, body: string) => "Text before.\n\n```" + lang + "\n" + body + "\n```\n";

describe("code in lessons", () => {
	it("puts ordinary code in a frame with its language and a copy button", () => {
		render(<Markdown>{fence("python", "print('hi')")}</Markdown>);
		expect(screen.getByText("python")).toBeTruthy();
		expect(screen.getByText("print('hi')")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Copy the code" })).toBeTruthy();
	});
	it("copies the code", async () => {
		const writeText = vi.fn(async () => {});
		Object.assign(navigator, { clipboard: { writeText } });
		render(<Markdown>{fence("js", "let a = 1;")}</Markdown>);
		fireEvent.click(screen.getByRole("button", { name: "Copy the code" }));
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("let a = 1;"));
		await screen.findByRole("button", { name: "Copied" });
	});
	it("leaves inline code alone", () => {
		render(<Markdown>{"Use `x` here."}</Markdown>);
		expect(screen.queryByRole("button", { name: "Copy the code" })).toBeNull();
	});
	it("draws a smiles block as a picture and a score for abc", async () => {
		draw.mockResolvedValue('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><path d="M0 0L5 5" stroke="#222222"/></svg>');
		render(<Markdown>{fence("smiles", "CCO")}</Markdown>);
		const img = await screen.findByRole("img", { name: "Chemical structure" });
		expect(img.querySelector("path")).toBeTruthy();
		expect(draw).toHaveBeenCalledWith("smiles", "CCO");
		cleanup();
		render(<Markdown>{fence("abc", "X:1\nM:4/4\nL:1/4\nK:C\nCDEF|")}</Markdown>);
		await screen.findByRole("img", { name: "Musical notation" });
		expect(draw).toHaveBeenLastCalledWith("abc", expect.stringContaining("K:C"));
	});
	it("shows the code with a plain reason when a block cannot be drawn", async () => {
		draw.mockRejectedValue(new Error("Use one molecule per block, with nothing else in it."));
		render(<Markdown>{fence("smiles", "CCO CCN")}</Markdown>);
		expect((await screen.findByRole("status")).textContent).toContain("Use one molecule per block");
		expect(screen.getByText("CCO CCN")).toBeTruthy();
	});
	it("does not draw tikz: it stays readable code", () => {
		render(<Markdown>{fence("tikz", "\\begin{tikzpicture}\\end{tikzpicture}")}</Markdown>);
		expect(draw).not.toHaveBeenCalled();
		expect(screen.getByText("tikz")).toBeTruthy();
	});
});
