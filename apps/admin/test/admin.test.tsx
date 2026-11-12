import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DataTable, sortRows, Stat, StatList, type Column } from "@/components/charts";
import { BarChart, LineChart } from "@/components/charts";
import { isActive, titleFor } from "@/components/shell/nav";
import { pct, planName, usd } from "@/lib/format";
import { parseDays } from "@/lib/range";

afterEach(cleanup);

interface Row {
	name: string;
	n: number;
}
const cols: Column<Row>[] = [
	{ key: "name", header: "Name", sort: (r) => r.name },
	{ key: "n", header: "Count", sort: (r) => r.n, align: "right" },
];
const rows: Row[] = [
	{ name: "b", n: 2 },
	{ name: "a", n: 10 },
	{ name: "c", n: 5 },
];

describe("range", () => {
	it("keeps allowed ranges and falls back to 30", () => {
		expect(parseDays("7")).toBe(7);
		expect(parseDays("365")).toBe(365);
		expect(parseDays("12")).toBe(30);
		expect(parseDays(null)).toBe(30);
		expect(parseDays("abc")).toBe(30);
	});
});

describe("format and nav", () => {
	it("formats", () => {
		expect(usd(1.5)).toBe("$1.50");
		expect(usd(1234)).toBe("$1,234");
		expect(pct(0.425, 1)).toBe("42.5%");
		expect(planName("own_key")).toBe("Your own AI");
		expect(planName("free")).toBe("Free");
	});
	it("matches the active nav item", () => {
		expect(isActive("/learners/abc", "/learners")).toBe(true);
		expect(isActive("/learners", "/")).toBe(false);
		expect(titleFor("/costs")).toBe("AI costs");
	});
});

describe("DataTable", () => {
	it("sorts rows by a column", () => {
		const col = cols[1]!;
		expect(sortRows(rows, col, "asc").map((r) => r.n)).toEqual([2, 5, 10]);
		expect(sortRows(rows, col, "desc").map((r) => r.n)).toEqual([10, 5, 2]);
		expect(sortRows(rows, cols[0], "asc").map((r) => r.name)).toEqual(["a", "b", "c"]);
	});
	it("sorts when a header is clicked", () => {
		render(<DataTable columns={cols} rows={rows} rowKey={(r) => r.name} />);
		fireEvent.click(screen.getByRole("button", { name: /Name/ }));
		const body = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0]!.textContent);
		expect(body()).toEqual(["a", "b", "c"]);
		fireEvent.click(screen.getByRole("button", { name: /Name/ }));
		expect(body()).toEqual(["c", "b", "a"]);
	});
	it("shows the empty state", () => {
		render(<DataTable columns={cols} rows={[]} rowKey={(r) => r.name} empty={<p>No learners yet.</p>} />);
		expect(screen.getByText("No learners yet.")).toBeTruthy();
	});
});

describe("charts", () => {
	it("Stat shows label and value", () => {
		render(
			<StatList>
				<Stat label="Learners" value="12" />
			</StatList>,
		);
		expect(screen.getByText("Learners")).toBeTruthy();
		expect(screen.getByText("12")).toBeTruthy();
	});
	it("charts with no data say so instead of drawing", () => {
		render(
			<>
				<LineChart series={[{ name: "Sign-ups", data: [{ day: "2026-11-01", value: 0 }] }]} />
				<BarChart data={[]} />
			</>,
		);
		expect(screen.getAllByText("Nothing to show yet")).toHaveLength(2);
	});
});
