import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import NotFound from "@/app/not-found";
import RootError from "@/app/error";
import AppError from "@/app/(app)/error";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

afterEach(cleanup);

/**
 * A learner who lands somewhere that does not exist, or on a page that broke, is told so in plain
 * words and always has a way to carry on. No screen is a dead end.
 */
describe("a page that does not exist", () => {
	it("says so, and offers Tracks and the home page", () => {
		render(<NotFound />);
		expect(screen.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Go to your tracks" }).getAttribute("href")).toBe("/tracks");
		expect(screen.getByRole("link", { name: "Renfy home" }).getAttribute("href")).toBe("/");
	});
});

describe("a page that broke", () => {
	it("inside the app: says what is safe, tries again, and offers Tracks", () => {
		const retry = vi.fn();
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		render(<AppError error={new Error("boom: secret detail")} retry={retry} />);
		expect(screen.getByRole("heading", { name: "This page ran into a problem" })).toBeTruthy();
		// The learner never sees the raw error.
		expect(screen.queryByText(/boom|secret detail/)).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
		expect(screen.getByRole("link", { name: "Go to your tracks" }).getAttribute("href")).toBe("/tracks");
		spy.mockRestore();
	});

	it("outside the app: the same, with the home page as the way out", () => {
		const retry = vi.fn();
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		render(<RootError error={new Error("boom")} retry={retry} />);
		expect(screen.getByRole("heading", { level: 1, name: "This page ran into a problem" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
		expect(screen.getByRole("link", { name: "Renfy home" }).getAttribute("href")).toBe("/");
		spy.mockRestore();
	});
});
