import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResetForm } from "@/components/auth/reset-form";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SignUpForm } from "@/components/auth/sign-up-form";

// The network edge is the only thing replaced: what the server answers.
const auth = vi.hoisted(() => ({ signUp: vi.fn(), signIn: vi.fn(), sendAgain: vi.fn(), reset: vi.fn(), replace: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
	signUp: { email: auth.signUp },
	signIn: { email: auth.signIn },
	authClient: { sendVerificationEmail: auth.sendAgain, resetPassword: auth.reset },
	safeNext: (n: string | null, f = "/tracks") => n ?? f,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: auth.replace }) }));

beforeEach(() => {
	for (const fn of Object.values(auth)) fn.mockReset();
});
afterEach(cleanup);

const show = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

/** What the server answers to a sign-up: a session token, or none while the email is unconfirmed. */
const joined = (token: string | null) => ({ data: { token, user: { id: "u1", email: "maya@example.com", name: "Maya" } }, error: null });

async function fillSignUp(password = "a long enough password") {
	fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Maya" } });
	fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maya@example.com" } });
	fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: password } });
	fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("what creating an account agrees to", () => {
	it("is said under the button, with links, once the terms and privacy pages are public", () => {
		show(<SignUpForm legal />);
		expect(screen.getByText(/By creating an account you agree to the/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("/terms");
		expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
	});

	it("is not mentioned while those pages do not exist", () => {
		show(<SignUpForm />);
		expect(screen.queryByText(/you agree to/)).toBeNull();
		expect(screen.queryByRole("link", { name: "Terms" })).toBeNull();
	});
});

describe("signing up when emails must be confirmed", () => {
	it("says to check the inbox, names the address, and does not go into the app", async () => {
		auth.signUp.mockResolvedValue(joined(null));
		show(<SignUpForm />);
		await fillSignUp();
		expect(await screen.findByRole("heading", { name: "Check your inbox" })).toBeTruthy();
		expect(screen.getByText(/maya@example\.com/)).toBeTruthy();
		expect(auth.replace).not.toHaveBeenCalled();
	});

	it("asks for the link to lead to the welcome page", async () => {
		auth.signUp.mockResolvedValue(joined(null));
		show(<SignUpForm />);
		await fillSignUp();
		await screen.findByRole("heading", { name: "Check your inbox" });
		expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "maya@example.com", callbackURL: "/welcome" }));
	});

	it("goes straight to the welcome page when the server signs the account in", async () => {
		auth.signUp.mockResolvedValue(joined("session-token"));
		show(<SignUpForm />);
		await fillSignUp();
		await waitFor(() => expect(auth.replace).toHaveBeenCalledWith("/welcome"));
		expect(screen.queryByRole("heading", { name: "Check your inbox" })).toBeNull();
	});

	it("sends the link again when asked, to the same address", async () => {
		auth.signUp.mockResolvedValue(joined(null));
		auth.sendAgain.mockResolvedValue({ data: { status: true }, error: null });
		show(<SignUpForm />);
		await fillSignUp();
		fireEvent.click(await screen.findByRole("button", { name: "Send it again" }));
		expect(await screen.findByText(/sent again/i)).toBeTruthy();
		expect(auth.sendAgain).toHaveBeenCalledWith({ email: "maya@example.com", callbackURL: "/welcome" });
	});

	it("says so when the link could not be sent again", async () => {
		auth.signUp.mockResolvedValue(joined(null));
		auth.sendAgain.mockResolvedValue({ data: null, error: { status: 429, code: "TOO_MANY_REQUESTS" } });
		show(<SignUpForm />);
		await fillSignUp();
		fireEvent.click(await screen.findByRole("button", { name: "Send it again" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/too many tries/i);
		expect(screen.queryByText(/sent again/i)).toBeNull();
	});

	it("lets a mistyped address be corrected", async () => {
		auth.signUp.mockResolvedValue(joined(null));
		show(<SignUpForm />);
		await fillSignUp();
		fireEvent.click(await screen.findByRole("button", { name: "Use a different email" }));
		expect(screen.getByLabelText("Email")).toBeTruthy();
		expect(screen.queryByRole("heading", { name: "Check your inbox" })).toBeNull();
	});
});

describe("the password rule", () => {
	it("asks for ten characters, as the server does, before sending anything", async () => {
		show(<SignUpForm />);
		await fillSignUp("ninechars");
		expect((await screen.findByRole("alert")).textContent).toMatch(/at least 10 characters/);
		expect(auth.signUp).not.toHaveBeenCalled();
	});

	it("asks for ten characters when choosing a new password too", async () => {
		window.history.pushState({}, "", "/reset-password?token=reset-token");
		show(<ResetForm />);
		fireEvent.change(await screen.findByLabelText(/^New password/), { target: { value: "ninechars" } });
		fireEvent.click(screen.getByRole("button", { name: /password/i }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/at least 10 characters/);
		expect(auth.reset).not.toHaveBeenCalled();
		window.history.pushState({}, "", "/");
	});
});

describe("signing in before the email is confirmed", () => {
	it("explains that a fresh link is on its way, and stays on the page", async () => {
		auth.signIn.mockResolvedValue({ data: null, error: { status: 403, code: "EMAIL_NOT_VERIFIED", message: "Email not verified" } });
		show(<SignInForm />);
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maya@example.com" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long enough password" } });
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/sent a fresh link/i);
		expect(auth.replace).not.toHaveBeenCalled();
	});
});
