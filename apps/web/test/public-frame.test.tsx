import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Page from "@/app/(public)/(auth)/sign-in/page";
import NotFound from "@/app/not-found";
import { ogCardElement } from "@/lib/og";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession: () => ({ data: null, isPending: false }), signIn: { email: vi.fn() } }, signIn: { email: vi.fn() }, useSession: () => ({ data: null, isPending: false }) }));

afterEach(cleanup);

describe("the public frame", () => {
	it("sign-in shows its form beside a glass panel", () => {
		const { container } = render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>);
		expect(screen.getByRole("heading", { level: 1, name: "Welcome back" })).toBeTruthy();
		expect(container.querySelector("form")).toBeTruthy();
		expect(container.querySelector(".rf-glass")).toBeTruthy();
		// The panel speaks of the tutor and tracks, not of the old daily sets or workouts.
		expect(container.querySelector(".rf-glass")?.textContent).toContain("Learn hard subjects properly.");
		expect(container.textContent).not.toMatch(/\bsets?\b|\bgym\b|stays\b/i);
	});

	it("the not-found screen has its heading and a drawn piece of equipment, no image", () => {
		const { container } = render(<NotFound />);
		expect(screen.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeTruthy();
		expect(container.querySelector("svg")).toBeTruthy();
		expect(container.querySelector("img")).toBeNull();
	});

	it("the link preview card is sky, not the old blue", () => {
		const s = JSON.stringify(ogCardElement({ label: "L", title: "T", foot: "F" }));
		expect(s).toContain("#0593c6");
		for (const old of ["#2f5bff", "#4268f5", "#fbfbf9", "#15161b"]) expect(s).not.toContain(old);
	});

	it("the icon is the white r on sky", () => {
		const svg = readFileSync(resolve(__dirname, "../app/icon.svg"), "utf8");
		expect(svg).toContain("#0593c6");
		expect(svg).not.toContain("#2f5bff");
	});
});
