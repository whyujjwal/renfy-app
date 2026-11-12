import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { DrawButton, DrawingPad, DrawingThumbs, useDrawing } from "@/components/chat/drawing-pad";

afterEach(cleanup);

function pad(open = true) {
	const hook = renderHook(() => useDrawing());
	act(() => hook.result.current.setOpen(open));
	const view = render(<DrawingPad drawing={hook.result.current} />);
	return { hook, view };
}

describe("the drawing pad", () => {
	it("has a labelled pen, eraser, undo and clear, and a way to close", () => {
		pad();
		for (const name of ["Pen", "Eraser", "Undo the last stroke", "Clear the drawing", "Close"]) expect(screen.getByRole("button", { name })).toBeTruthy();
		expect(screen.getByRole("img", { name: /Drawing sheet/ })).toBeTruthy();
	});
	it("starts with undo and clear off, and says what the sheet is for", () => {
		pad();
		expect((screen.getByRole("button", { name: "Undo the last stroke" }) as HTMLButtonElement).disabled).toBe(true);
		expect((screen.getByRole("button", { name: "Clear the drawing" }) as HTMLButtonElement).disabled).toBe(true);
		expect(screen.getByText("Draw here. It is sent with your next answer.")).toBeTruthy();
	});
	it("shows which tool is on", () => {
		pad();
		fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
		expect(screen.getByRole("button", { name: "Eraser" }).getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByRole("button", { name: "Pen" }).getAttribute("aria-pressed")).toBe("false");
	});
	it("gives nothing to send until something is drawn", () => {
		const hook = renderHook(() => useDrawing());
		expect(hook.result.current.images()).toEqual([]);
	});
	it("the button says whether there is a drawing", () => {
		const hook = renderHook(() => useDrawing());
		const { rerender } = render(<DrawButton drawing={hook.result.current} />);
		expect(screen.getByRole("button", { name: "Draw an answer" }).textContent).toContain("Draw");
		act(() => hook.result.current.setStrokes([{ points: [{ x: 1, y: 1 }] }]));
		rerender(<DrawButton drawing={hook.result.current} />);
		expect(screen.getByRole("button").textContent).toContain("Drawing added");
	});
	it("shows earlier drawings from the chat's own address", () => {
		render(<DrawingThumbs chatId="c1" ids={["m1.2"]} />);
		expect(screen.getByAltText("Your drawing 1").getAttribute("src")).toBe("/api/v1/chats/c1/drawings/m1.2");
		cleanup();
		const { container } = render(<DrawingThumbs chatId="c1" ids={[]} />);
		expect(container.innerHTML).toBe("");
	});
});
