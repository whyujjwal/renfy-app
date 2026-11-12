import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@renfy/client";
import type { DictationView, PromptsView } from "@renfy/core/workspace";
import { DictationSection } from "@/components/settings/dictation-section";
import { KeyboardSection } from "@/components/settings/keyboard-section";
import { TutorSection } from "@/components/settings/tutor-section";
import { AppearanceExtras } from "@/components/settings/appearance-extras";
import { SECTIONS } from "@/components/settings/helpers";
import { PREFS, renderWithApi } from "./workspace-helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/settings/dictation" }));
afterEach(cleanup);

describe("settings sections", () => {
	it("lists the new sections, apart from Connections", () => {
		const ids = SECTIONS.map((s) => s.id);
		for (const id of ["dictation", "keyboard", "tutor"]) expect(ids).toContain(id);
		expect(SECTIONS.find((s) => s.id === "tutor")!.label).toBe("Tutor");
	});
});

describe("Dictation settings", () => {
	function setup(state: { saved: boolean; last4: string | null } = { saved: false, last4: null }, fail?: ApiError) {
		let view: DictationView = { ...state, language: "en" };
		return renderWithApi(<DictationSection />, (name, o) => {
			if (name === "dictation") return view;
			if (name === "saveDictationKey") {
				if (fail) throw fail;
				view = { ...view, saved: true, last4: String((o?.body as { key: string }).key).slice(-4) };
				return view;
			}
			if (name === "deleteDictationKey") {
				view = { ...view, saved: false, last4: null };
				return view;
			}
			if (name === "workspace") return { ...PREFS, dictationLanguage: view.language };
			if (name === "updateWorkspace") {
				view = { ...view, language: (o?.body as { dictationLanguage: string }).dictationLanguage };
				return { ...PREFS, dictationLanguage: view.language };
			}
			return { ok: true };
		});
	}

	it("asks for the key in a password field and says what it is for", async () => {
		setup();
		const field = (await screen.findByLabelText("Deepgram key")) as HTMLInputElement;
		expect(field.type).toBe("password");
		expect(document.body.textContent).toMatch(/encrypted/i);
		expect(document.body.textContent).toMatch(/works for everyone/i);
	});

	it("saves the key, then shows only dots and the last four characters", async () => {
		const { client } = setup();
		const field = (await screen.findByLabelText("Deepgram key")) as HTMLInputElement;
		fireEvent.change(field, { target: { value: "dg_live_abcdefghijklmnop1234" } });
		fireEvent.click(screen.getByRole("button", { name: "Save key" }));
		await screen.findByText(/ending in 1234/);
		expect(client.call).toHaveBeenCalledWith("saveDictationKey", expect.objectContaining({ body: { key: "dg_live_abcdefghijklmnop1234" } }));
		expect(document.body.textContent).not.toContain("dg_live_abcdefghijklmnop");
		expect(screen.queryByLabelText("Deepgram key")).toBeNull();
	});

	it("shows what to do when the key is refused", async () => {
		setup(undefined, new ApiError("The speech service did not accept that key. Check it, and make sure it has at least Member permission.", 422));
		fireEvent.change(await screen.findByLabelText("Deepgram key"), { target: { value: "x".repeat(24) } });
		fireEvent.click(screen.getByRole("button", { name: "Save key" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/Member permission/);
	});

	it("removes the key only after a confirmation", async () => {
		const { client } = setup({ saved: true, last4: "1234" });
		await screen.findByText(/ending in 1234/);
		fireEvent.click(screen.getByRole("button", { name: "Remove key" }));
		const dialog = screen.getByRole("dialog");
		expect(client.call).not.toHaveBeenCalledWith("deleteDictationKey", expect.anything());
		fireEvent.click(within(dialog).getByRole("button", { name: "Remove key" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("deleteDictationKey", expect.anything()));
		await screen.findByLabelText("Deepgram key");
	});

	it("saves the language", async () => {
		const { client } = setup();
		const select = await screen.findByLabelText("Language");
		fireEvent.change(select, { target: { value: "en-GB" } });
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateWorkspace", expect.objectContaining({ body: { dictationLanguage: "en-GB" } })));
	});
});

describe("Keyboard settings", () => {
	function setup(keymap: Record<string, string> = {}) {
		let prefs = { ...PREFS, keymap };
		return renderWithApi(<KeyboardSection />, (name, o) => {
			if (name === "workspace") return prefs;
			if (name === "updateWorkspace") {
				prefs = { ...prefs, ...(o?.body as object) } as typeof prefs;
				return prefs;
			}
			return { ok: true };
		});
	}

	it("lists every shortcut with its keys", async () => {
		setup({ find: "alt+f" });
		const row = (await screen.findByText("Find in this session")).closest("li")!;
		expect(row.textContent).toMatch(/Alt\+F|⌥F/);
		expect(screen.getByText("Search or jump to").closest("li")!.textContent).toMatch(/Ctrl\+J|⌘J/);
	});

	it("rebinds a shortcut by pressing the new keys, and saves it on the server", async () => {
		const { client } = setup();
		fireEvent.click(await screen.findByRole("button", { name: "Change Find in this session" }));
		const capture = screen.getByRole("button", { name: /Press the new keys/ });
		fireEvent.keyDown(capture, { key: "f", altKey: true });
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateWorkspace", expect.objectContaining({ body: { keymap: { find: "alt+f" } } })));
	});

	it("refuses a clash and says which shortcut has it", async () => {
		const { client } = setup();
		fireEvent.click(await screen.findByRole("button", { name: "Change Find in this session" }));
		fireEvent.keyDown(screen.getByRole("button", { name: /Press the new keys/ }), { key: ",", ctrlKey: true });
		expect((await screen.findByRole("alert")).textContent).toMatch(/Open settings/);
		expect(client.call).not.toHaveBeenCalledWith("updateWorkspace", expect.anything());
	});

	it("leaves capture on Escape without changing anything", async () => {
		const { client } = setup();
		fireEvent.click(await screen.findByRole("button", { name: "Change Find in this session" }));
		fireEvent.keyDown(screen.getByRole("button", { name: /Press the new keys/ }), { key: "Escape" });
		expect(screen.queryByRole("button", { name: /Press the new keys/ })).toBeNull();
		expect(client.call).not.toHaveBeenCalledWith("updateWorkspace", expect.anything());
	});

	it("resets one shortcut, and all of them behind a confirmation", async () => {
		const { client } = setup({ find: "alt+f", "new-session": "alt+m" });
		fireEvent.click(await screen.findByRole("button", { name: "Reset Find in this session" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateWorkspace", expect.objectContaining({ body: { keymap: { "new-session": "alt+m" } } })));
		fireEvent.click(await screen.findByRole("button", { name: "Reset all shortcuts" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reset all shortcuts" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateWorkspace", expect.objectContaining({ body: { keymap: {} } })));
	});
});

describe("Tutor settings", () => {
	const view = (over: Partial<PromptsView["segments"][number]> = {}): PromptsView => ({
		segments: [
			{ key: "system", title: "Base instructions", agents: ["prober", "teacher"], text: "You are the tutor.", override: null, enabled: false },
			{ key: "shared:10-voice", title: "Voice", agents: ["prober", "teacher", "practitioner"], text: "No praise.", override: null, enabled: false, ...over },
		],
	});

	function setup(initial = view()) {
		let current = initial;
		return renderWithApi(<TutorSection />, (name, o) => {
			if (name === "prompts") return current;
			if (name === "savePrompt") {
				const key = o!.params!.key!;
				const b = o!.body as { text: string; enabled?: boolean };
				current = { segments: current.segments.map((s) => (s.key === key ? { ...s, override: b.text, enabled: b.enabled ?? true } : s)) };
				return current;
			}
			if (name === "resetPrompt") {
				const key = o!.params!.key!;
				current = { segments: current.segments.map((s) => (s.key === key ? { ...s, override: null, enabled: false } : s)) };
				return current;
			}
			return { ok: true };
		});
	}

	it("lists the instructions and shows the default text of the one picked, in a mono editor", async () => {
		setup();
		fireEvent.click(await screen.findByRole("button", { name: /Voice/ }));
		const editor = screen.getByLabelText("Instruction text") as HTMLTextAreaElement;
		expect(editor.value).toBe("No praise.");
		expect(editor.className).toMatch(/font-mono/);
		expect(screen.getAllByText("Default").length).toBeGreaterThan(0);
	});

	it("saves the learner's own wording for that instruction", async () => {
		const { client } = setup();
		fireEvent.click(await screen.findByRole("button", { name: /Voice/ }));
		fireEvent.change(screen.getByLabelText("Instruction text"), { target: { value: "Keep it brief." } });
		fireEvent.click(screen.getByRole("button", { name: "Save my wording" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("savePrompt", expect.objectContaining({ params: { key: "shared:10-voice" }, body: { text: "Keep it brief.", enabled: true } })));
		await screen.findByText(/Your wording is on/);
	});

	it("says it applies only to this learner's sessions", async () => {
		setup();
		fireEvent.click(await screen.findByRole("button", { name: /Voice/ }));
		expect(document.body.textContent).toMatch(/only in your own sessions/i);
	});

	it("switches a saved wording off and back on without losing the text", async () => {
		const { client } = setup(view({ override: "Mine.", enabled: true }));
		fireEvent.click(await screen.findByRole("button", { name: /Voice/ }));
		fireEvent.click(screen.getByRole("switch", { name: /Use my wording/ }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("savePrompt", expect.objectContaining({ body: { text: "Mine.", enabled: false } })));
	});

	it("resets to the default only after a confirmation", async () => {
		const { client } = setup(view({ override: "Mine.", enabled: true }));
		fireEvent.click(await screen.findByRole("button", { name: /Voice/ }));
		fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
		const dialog = screen.getByRole("dialog");
		expect(client.call).not.toHaveBeenCalledWith("resetPrompt", expect.anything());
		fireEvent.click(within(dialog).getByRole("button", { name: "Reset to default" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("resetPrompt", expect.objectContaining({ params: { key: "shared:10-voice" } })));
		await waitFor(() => expect((screen.getByLabelText("Instruction text") as HTMLTextAreaElement).value).toBe("No praise."));
	});
});

describe("Appearance extras", () => {
	function setup() {
		let prefs = PREFS;
		return renderWithApi(<AppearanceExtras />, (name, o) => {
			if (name === "workspace") return prefs;
			if (name === "updateWorkspace") {
				const b = o!.body as { appearance?: typeof prefs.appearance };
				if (b.appearance) prefs = { ...prefs, appearance: b.appearance };
				return prefs;
			}
			return { ok: true };
		});
	}
	const lastAppearance = (client: { call: ReturnType<typeof vi.fn> }) => {
		const calls = client.call.mock.calls.filter((c) => c[0] === "updateWorkspace");
		return (calls.at(-1)![1] as { body: { appearance: Record<string, unknown> } }).body.appearance;
	};

	it("offers theme cards that preview the palette, and saves the one picked", async () => {
		const { client } = setup();
		const group = await screen.findByRole("radiogroup", { name: "Theme" });
		expect(within(group).getByRole("radio", { name: /Renfy/ }).getAttribute("aria-checked")).toBe("true");
		fireEvent.click(within(group).getByRole("radio", { name: /Ivory/ }));
		await waitFor(() => expect(lastAppearance(client).customTheme).toMatchObject({ name: "Ivory", mode: "light" }));
		await waitFor(() => expect(within(screen.getByRole("radiogroup", { name: "Theme" })).getByRole("radio", { name: /Ivory/ }).getAttribute("aria-checked")).toBe("true"));
	});

	it("goes back to the Renfy look from a theme", async () => {
		const { client } = setup();
		fireEvent.click(within(await screen.findByRole("radiogroup", { name: "Theme" })).getByRole("radio", { name: /Pastel/ }));
		await waitFor(() => expect(lastAppearance(client).customTheme).not.toBeNull());
		fireEvent.click(within(screen.getByRole("radiogroup", { name: "Theme" })).getByRole("radio", { name: /Renfy/ }));
		await waitFor(() => expect(lastAppearance(client).customTheme).toBeNull());
	});

	it("saves the reading font, size and heading weight", async () => {
		const { client } = setup();
		fireEvent.click(await screen.findByRole("radio", { name: "Serif" }));
		await waitFor(() => expect(lastAppearance(client).readingFont).toBe("serif"));
		fireEvent.change(screen.getByLabelText("Reading size"), { target: { value: "19" } });
		await waitFor(() => expect(lastAppearance(client).readingSize).toBe(19));
		fireEvent.click(screen.getByRole("radio", { name: "Semibold" }));
		await waitFor(() => expect(lastAppearance(client).headingWeight).toBe(600));
	});

	it("saves a bold color, and clears it again", async () => {
		const { client } = setup();
		fireEvent.change(await screen.findByLabelText("Bold text color"), { target: { value: "#aa3300" } });
		await waitFor(() => expect(lastAppearance(client).bold).toBe("#aa3300"));
		fireEvent.click(screen.getByRole("button", { name: "Use the theme color for bold text" }));
		await waitFor(() => expect(lastAppearance(client).bold).toBeNull());
	});

	it("imports a theme file, and names the key when the file is wrong", async () => {
		const { client } = setup();
		const input = (await screen.findByLabelText("Import a theme file")) as HTMLInputElement;
		const file = (text: string) => new File([text], "t.json", { type: "application/json" });
		fireEvent.change(input, { target: { files: [file(JSON.stringify({ name: "Night", mode: "dark", colors: { background: "#000" } }))] } });
		expect((await screen.findByRole("alert")).textContent).toMatch(/surface/);
		expect(client.call).not.toHaveBeenCalledWith("updateWorkspace", expect.anything());
	});
});
