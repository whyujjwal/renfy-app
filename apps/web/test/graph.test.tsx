import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { GraphPage } from "@renfy/core/contract";
import { graphSnapshot, type GraphChain, type GraphNode } from "@renfy/core/graph";
import { chainRows, ideaGroups } from "@renfy/core/graph-lists";
import { thresholdLabel } from "@/components/graph/logic";
import { ChainsList } from "@/components/graph/chains-list";
import { NodeDetail } from "@/components/graph/node-detail";
import { NotesImport } from "@/components/graph/notes-import";
import { PickPanel } from "@/components/graph/pick-panel";
import { GraphSettingsForm } from "@/components/graph/graph-settings";
import { GraphContextCard } from "@/components/graph/graph-context-card";
import { GraphEmpty } from "@/components/graph/graph-page";
import { SessionsList } from "@/components/sessions/sessions-view";
import { BACKGROUND_NAV, GRAPH_NAV, navFor } from "@/components/shell/nav";

vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));
afterEach(cleanup);

const NOW = "2026-11-12T10:00:00.000Z";
const node = (id: string, name: string, chat: string): GraphNode => ({ id, name, statement: `${name} holds.`, aliases: [], createdAt: NOW, provenance: [{ chatId: chat, messageId: "" }] });
const chain = (id: string, premises: string[], conclusion: string): GraphChain => ({ id, premises, conclusion, createdAt: NOW, provenance: [{ chatId: "c1", messageId: "" }] });
const nodes = [node("n_1", "Force", "c1"), node("n_2", "Mass", "c1"), node("n_3", "Energy", "src_1")];
const graph = graphSnapshot({ nodes, chains: [chain("arg_1", ["n_2"], "n_1")] }, { sessions: { c1: "How force works" }, fileSources: { src_1: "Physics notes" } });

describe("the menu", () => {
	it("keeps the knowledge graph in the footer, first, above Background agents, whatever the track", () => {
		expect(GRAPH_NAV).toMatchObject({ href: "/graph", label: "Knowledge graph" });
		expect(BACKGROUND_NAV.href).toBe("/background");
		for (const scope of [{ kind: "track", id: "t1" }, { kind: "free" }, { kind: "none" }] as const) {
			expect(navFor(scope).some((n) => n.href === "/graph")).toBe(false);
		}
	});
});

describe("reading the graph as lists", () => {
	it("turns chains into rows of names", () => {
		expect(chainRows(graph)).toEqual([{ id: "arg_1", premises: [{ id: "n_2", name: "Mass" }], conclusion: { id: "n_1", name: "Force" } }]);
	});
	it("groups ideas by the session that taught them, with the session's name", () => {
		const groups = ideaGroups(graph);
		expect(groups.map((g) => [g.label, g.ideas.map((i) => i.name)])).toEqual([
			["How force works", ["Force", "Mass"]],
			["Physics notes", ["Energy"]],
		]);
	});
	it("says a threshold in words, not tokens", () => {
		expect(thresholdLabel(4096)).toBe("About 3,100 words");
		expect(thresholdLabel(500)).toBe("About 400 words");
	});
});

describe("ChainsList", () => {
	const base = { graph, query: "", selectedId: null, picked: new Set<string>(), pickMode: false, onSelect: () => {}, onTogglePick: () => {} };
	it("shows each argument, then the ideas by session", () => {
		render(<ChainsList {...base} />);
		const row = screen.getByTestId("chain-arg_1");
		expect(row.textContent).toContain("Mass");
		expect(row.textContent).toContain("Force");
		expect(screen.getByRole("heading", { name: "How force works" })).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Physics notes" })).toBeTruthy();
	});
	it("narrows by search", () => {
		render(<ChainsList {...base} query="energy" />);
		expect(screen.queryByTestId("chain-arg_1")).toBeNull();
		expect(screen.getByText("Energy")).toBeTruthy();
		expect(screen.queryByText("Mass")).toBeNull();
	});
	it("opens an idea, and in pick mode picks it instead", () => {
		const onSelect = vi.fn();
		const onTogglePick = vi.fn();
		const { rerender } = render(<ChainsList {...base} onSelect={onSelect} onTogglePick={onTogglePick} />);
		fireEvent.click(screen.getByRole("button", { name: "Energy" }));
		expect(onSelect).toHaveBeenCalledWith("n_3");
		rerender(<ChainsList {...base} pickMode onSelect={onSelect} onTogglePick={onTogglePick} />);
		fireEvent.click(screen.getByRole("checkbox", { name: "Energy" }));
		expect(onTogglePick).toHaveBeenCalledWith("n_3");
	});
});

describe("NodeDetail", () => {
	it("shows the idea, its other wordings, and links back to the sessions that taught it", () => {
		const n = { ...nodes[0]!, aliases: ["F = ma"] };
		const g = graphSnapshot({ nodes: [n, nodes[1]!], chains: [] }, { sessions: { c1: "How force works" }, fileSources: {} });
		render(<NodeDetail node={n} graph={g} onDelete={() => {}} deleting={false} onClose={() => {}} />);
		expect(screen.getByText("Force holds.")).toBeTruthy();
		expect(screen.getByText("F = ma")).toBeTruthy();
		expect(screen.getByRole("link", { name: "How force works" }).getAttribute("href")).toBe("/chat/c1");
	});
	it("asks before deleting, and says what goes with it", () => {
		const onDelete = vi.fn();
		render(<NodeDetail node={nodes[0]!} graph={graph} onDelete={onDelete} deleting={false} onClose={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Delete idea" }));
		expect(onDelete).not.toHaveBeenCalled();
		const dialog = screen.getByRole("dialog");
		expect(dialog.textContent).toMatch(/1 argument/);
		fireEvent.click(within(dialog).getByRole("button", { name: "Delete idea" }));
		expect(onDelete).toHaveBeenCalledWith("n_1");
	});
});

describe("NotesImport", () => {
	const open = (over = {}) => {
		const onImport = vi.fn();
		render(<NotesImport open onClose={() => {}} onImport={onImport} busy={false} error={null} {...over} />);
		return onImport;
	};
	it("sends pasted notes with a title", () => {
		const onImport = open();
		fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Week 3" } });
		fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Force is mass times acceleration, always." } });
		fireEvent.click(screen.getByRole("button", { name: "Add to graph" }));
		expect(onImport).toHaveBeenCalledWith({ title: "Week 3", kind: "paste", text: "Force is mass times acceleration, always." });
	});
	it("fills the notes from a text or Markdown file and names the title after it", async () => {
		const onImport = open();
		const file = new File(["# Energy\nEnergy is conserved in a closed system."], "energy.md", { type: "text/markdown" });
		fireEvent.change(screen.getByLabelText("Or choose a text or Markdown file"), { target: { files: [file] } });
		await waitFor(() => expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toContain("Energy is conserved"));
		expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("energy");
		fireEvent.click(screen.getByRole("button", { name: "Add to graph" }));
		expect(onImport).toHaveBeenCalledWith(expect.objectContaining({ kind: "file", title: "energy" }));
	});
	it("refuses a file that is not text, in plain words", async () => {
		open();
		const file = new File(["x"], "scan.pdf", { type: "application/pdf" });
		fireEvent.change(screen.getByLabelText("Or choose a text or Markdown file"), { target: { files: [file] } });
		expect((await screen.findByRole("alert")).textContent).toMatch(/text or Markdown/);
	});
	it("asks for notes before sending, and shows a server error", () => {
		const onImport = open({ error: "These notes are too long. Import them in parts." });
		fireEvent.click(screen.getByRole("button", { name: "Add to graph" }));
		expect(onImport).not.toHaveBeenCalled();
		expect(screen.getAllByRole("alert").map((a) => a.textContent).join(" ")).toMatch(/Paste some notes|too long/);
	});
});

describe("PickPanel", () => {
	it("starts a teaching session with the picked ideas, and a practice one when asked", () => {
		const onStart = vi.fn();
		render(<PickPanel graph={graph} onStart={onStart} busy={false} error={null} />);
		expect(screen.getByRole("button", { name: "Start session" }).hasAttribute("disabled")).toBe(true);
		fireEvent.click(screen.getByRole("checkbox", { name: "Force" }));
		fireEvent.click(screen.getByRole("checkbox", { name: "Mass" }));
		fireEvent.click(screen.getByRole("button", { name: "Start session" }));
		expect(onStart).toHaveBeenCalledWith("teach", ["n_1", "n_2"]);
		fireEvent.click(screen.getByLabelText("Practise"));
		fireEvent.click(screen.getByRole("button", { name: "Start session" }));
		expect(onStart).toHaveBeenLastCalledWith("practice", ["n_1", "n_2"]);
	});
	it("finds ideas by search", () => {
		render(<PickPanel graph={graph} onStart={() => {}} busy={false} error={null} />);
		fireEvent.change(screen.getByLabelText("Search ideas"), { target: { value: "ener" } });
		expect(screen.queryByRole("checkbox", { name: "Force" })).toBeNull();
		expect(screen.getByRole("checkbox", { name: "Energy" })).toBeTruthy();
	});
	it("says what to do when the graph is empty", () => {
		render(<PickPanel graph={graphSnapshot({ nodes: [], chains: [] }, { sessions: {}, fileSources: {} })} onStart={() => {}} busy={false} error={null} />);
		expect(screen.getByText(/no ideas yet/i)).toBeTruthy();
	});
});

describe("GraphSettingsForm", () => {
	const props = { settings: { enabled: true, graphTools: true, extractionTokens: 4096 }, render: { nodeSize: 8, edgeWidth: 1.2, labelZoom: 0.7, clusterLabels: true } };
	it("changes each switch and the threshold through callbacks", () => {
		const onSettings = vi.fn();
		const onRender = vi.fn();
		render(<GraphSettingsForm {...props} onSettings={onSettings} onRender={onRender} />);
		fireEvent.click(screen.getByLabelText("Add ideas from my sessions and notes"));
		expect(onSettings).toHaveBeenCalledWith({ enabled: false });
		fireEvent.click(screen.getByLabelText("Let the tutor see my graph"));
		expect(onSettings).toHaveBeenCalledWith({ graphTools: false });
		fireEvent.change(screen.getByLabelText("How much of a session to read at a time"), { target: { value: "1500" } });
		expect(onSettings).toHaveBeenCalledWith({ extractionTokens: 1500 });
		fireEvent.click(screen.getByLabelText("Show session names on the map"));
		expect(onRender).toHaveBeenCalledWith({ clusterLabels: false });
	});
	it("explains each control in a line", () => {
		render(<GraphSettingsForm {...props} onSettings={() => {}} onRender={() => {}} />);
		expect(screen.getByText(/names of your sessions and ideas, not your notes/i)).toBeTruthy();
	});
});

describe("GraphContextCard", () => {
	it("is closed at first and opens to the ideas and the reasoning", () => {
		render(<GraphContextCard data={{ propositions: [{ id: "n_1", name: "Force", statement: "Force holds." }], chains: ["Mass → Force"] }} />);
		expect(screen.queryByText("Force holds.")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /From your graph/ }));
		expect(screen.getByText(/Force holds\./)).toBeTruthy();
		expect(screen.getByText("Mass → Force")).toBeTruthy();
	});
});

describe("GraphEmpty", () => {
	it("offers adding notes when the graph has nothing", () => {
		const onAdd = vi.fn();
		render(<GraphEmpty onAdd={onAdd} />);
		fireEvent.click(screen.getByRole("button", { name: "Add notes" }));
		expect(onAdd).toHaveBeenCalled();
	});
});

describe("the sessions block", () => {
	it("has a button beside the plus that starts a session from the graph", () => {
		const onGraph = vi.fn();
		render(<SessionsList sessions={[]} filter="all" onFilter={() => {}} query="" onQuery={() => {}} activeId={null} now={new Date(NOW)} onNew={() => {}} onGraph={onGraph} onRename={() => {}} onDelete={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Start from your graph" }));
		expect(onGraph).toHaveBeenCalled();
	});
	it("shows no such button when the page does not offer it", () => {
		render(<SessionsList sessions={[]} filter="all" onFilter={() => {}} query="" onQuery={() => {}} activeId={null} now={new Date(NOW)} onNew={() => {}} onRename={() => {}} onDelete={() => {}} />);
		expect(screen.queryByRole("button", { name: "Start from your graph" })).toBeNull();
	});
});

export type { GraphPage };
