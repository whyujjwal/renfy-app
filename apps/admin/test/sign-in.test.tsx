import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SignInPage from "@/app/sign-in/page";

// Only the network edge is replaced: what the server answers to a sign-in.
const auth = vi.hoisted(() => ({ signIn: vi.fn(), replace: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signIn: { email: auth.signIn }, useSession: () => ({ data: null }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: auth.replace }) }));

beforeEach(() => {
	auth.signIn.mockReset();
	auth.replace.mockReset();
});
afterEach(cleanup);

async function trySignIn(error: { status: number; code?: string; message?: string }) {
	auth.signIn.mockResolvedValue({ data: null, error });
	render(<SignInPage />);
	fireEvent.change(screen.getByLabelText("Email"), { target: { value: "boss@example.com" } });
	fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long enough password" } });
	fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
	return (await screen.findByRole("alert")).textContent ?? "";
}

describe("admin sign-in", () => {
	it("tells an admin who has not confirmed their email that a fresh link was sent", async () => {
		expect(await trySignIn({ status: 403, code: "EMAIL_NOT_VERIFIED", message: "Email not verified" })).toMatch(/fresh link/);
		expect(auth.replace).not.toHaveBeenCalled();
	});

	it("still says a wrong password is a wrong password", async () => {
		expect(await trySignIn({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" })).toBe("That email and password do not match.");
	});

	it("says to try again when the server has a problem", async () => {
		expect(await trySignIn({ status: 500 })).toBe("Could not sign in. Try again in a moment.");
	});
});
