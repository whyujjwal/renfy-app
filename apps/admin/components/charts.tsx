"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
	Bar,
	BarChart as RBarChart,
	CartesianGrid,
	Cell,
	Legend,
	Line,
	LineChart as RLineChart,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { shortDay } from "@/lib/format";
import { cn, EmptyState } from "@/components/ui";

/** Series colours: token variables, so both themes follow. */
export const SERIES_COLORS = [
	"var(--rf-primary)",
	"var(--rf-track-coral)",
	"var(--rf-track-mint)",
	"var(--rf-track-violet)",
	"var(--rf-track-sun)",
] as const;

export interface Point {
	day: string;
	value: number;
}

const AXIS = { fontSize: 11, fill: "var(--rf-muted-foreground)" } as const;
const GRID = "var(--rf-border)";

function ChartTooltip({
	active,
	payload,
	label,
	format,
	labelFormat,
}: {
	active?: boolean;
	payload?: Array<{ name?: string | number; value?: number | string; color?: string }>;
	label?: string | number;
	format: (n: number) => string;
	labelFormat?: (l: string) => string;
}) {
	if (!active || !payload?.length) return null;
	return (
		<div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm">
			<p className="mb-1 text-muted-foreground">{labelFormat ? labelFormat(String(label)) : String(label)}</p>
			{payload.map((p, i) => (
				<p key={i} className="flex items-center gap-2">
					<span className="size-2 rounded-full" style={{ background: p.color }} />
					<span>{p.name}</span>
					<span className="tabular ml-auto font-medium">{format(Number(p.value))}</span>
				</p>
			))}
		</div>
	);
}

function hasData(values: number[]): boolean {
	return values.some((v) => v !== 0);
}

function legendText(v: string) {
	return <span style={{ color: "var(--rf-muted-foreground)" }}>{v}</span>;
}

const NO_DATA = <EmptyState title="Nothing to show yet">Numbers appear here once people start using Renfy.</EmptyState>;

export interface LineSeries {
	name: string;
	data: Point[];
	color?: string;
}

/** One or more daily lines. */
export function LineChart({
	series,
	format = (n) => String(n),
	height = 220,
	yMax,
}: {
	series: LineSeries[];
	format?: (n: number) => string;
	height?: number;
	yMax?: number;
}) {
	const rows = useMemo(() => {
		const byDay = new Map<string, Record<string, number | string>>();
		for (const s of series) {
			for (const p of s.data) {
				const row = byDay.get(p.day) ?? { day: p.day };
				row[s.name] = p.value;
				byDay.set(p.day, row);
			}
		}
		return [...byDay.values()].sort((a, b) => String(a.day).localeCompare(String(b.day)));
	}, [series]);
	if (!hasData(series.flatMap((s) => s.data.map((p) => p.value)))) return NO_DATA;
	return (
		<div style={{ height }} role="img" aria-label={`Line chart: ${series.map((s) => s.name).join(", ")}`}>
			<ResponsiveContainer width="100%" height="100%">
				<RLineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
					<CartesianGrid stroke={GRID} vertical={false} />
					<XAxis dataKey="day" tickFormatter={shortDay} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={32} />
					<YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width={52} domain={yMax ? [0, yMax] : [0, "auto"]} />
					<Tooltip content={<ChartTooltip format={format} labelFormat={shortDay} />} />
					{series.length > 1 ? <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={legendText} /> : null}
					{series.map((s, i) => (
						<Line
							key={s.name}
							type="monotone"
							dataKey={s.name}
							stroke={s.color ?? SERIES_COLORS[i % SERIES_COLORS.length]}
							strokeWidth={2}
							dot={false}
							activeDot={{ r: 4 }}
							isAnimationActive={false}
						/>
					))}
				</RLineChart>
			</ResponsiveContainer>
		</div>
	);
}

/** Daily or categorical bars in one colour. */
export function BarChart({
	data,
	format = (n) => String(n),
	height = 220,
	color = SERIES_COLORS[0],
	name = "Value",
	horizontal = false,
	labelFormat = shortDay,
}: {
	data: Array<{ day?: string; label?: string; value: number }>;
	format?: (n: number) => string;
	height?: number;
	color?: string;
	name?: string;
	/** Horizontal bars with category labels (used for funnels). */
	horizontal?: boolean;
	labelFormat?: (l: string) => string;
}) {
	const rows = data.map((d) => ({ x: d.label ?? d.day ?? "", value: d.value }));
	if (!hasData(rows.map((r) => r.value))) return NO_DATA;
	const h = horizontal ? Math.max(height, rows.length * 44) : height;
	return (
		<div style={{ height: h }} role="img" aria-label={`Bar chart: ${name}`}>
			<ResponsiveContainer width="100%" height="100%">
				<RBarChart data={rows} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 6, right: 8, bottom: 0, left: horizontal ? 0 : -12 }}>
					<CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
					{horizontal ? (
						<>
							<XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} />
							<YAxis type="category" dataKey="x" tick={AXIS} tickLine={false} axisLine={false} width={120} />
						</>
					) : (
						<>
							<XAxis dataKey="x" tickFormatter={labelFormat} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={32} />
							<YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width={52} />
						</>
					)}
					<Tooltip cursor={{ fill: "var(--rf-secondary)" }} content={<ChartTooltip format={format} labelFormat={labelFormat} />} />
					<Bar dataKey="value" name={name} fill={color} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} isAnimationActive={false} maxBarSize={36} />
				</RBarChart>
			</ResponsiveContainer>
		</div>
	);
}

/** Bars split into parts, one stack per row. */
export function StackedBar({
	rows,
	keys,
	format = (n) => String(n),
	height = 240,
	labelFormat = shortDay,
}: {
	rows: Array<{ label: string; values: Record<string, number> }>;
	keys: string[];
	format?: (n: number) => string;
	height?: number;
	labelFormat?: (l: string) => string;
}) {
	const flat = rows.map((r) => ({ label: r.label, ...r.values }));
	if (!hasData(rows.flatMap((r) => keys.map((k) => r.values[k] ?? 0)))) return NO_DATA;
	return (
		<div style={{ height }} role="img" aria-label={`Stacked bar chart: ${keys.join(", ")}`}>
			<ResponsiveContainer width="100%" height="100%">
				<RBarChart data={flat} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
					<CartesianGrid stroke={GRID} vertical={false} />
					<XAxis dataKey="label" tickFormatter={labelFormat} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={32} />
					<YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width={52} />
					<Tooltip cursor={{ fill: "var(--rf-secondary)" }} content={<ChartTooltip format={format} labelFormat={labelFormat} />} />
					<Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={legendText} />
					{keys.map((k, i) => (
						<Bar key={k} dataKey={k} stackId="a" fill={SERIES_COLORS[i % SERIES_COLORS.length]} isAnimationActive={false} maxBarSize={36} />
					))}
				</RBarChart>
			</ResponsiveContainer>
		</div>
	);
}

/** A ring with a legend beside it; the legend carries the numbers. */
export function Donut({
	data,
	format = (n) => String(n),
	height = 180,
}: {
	data: Array<{ name: string; value: number }>;
	format?: (n: number) => string;
	height?: number;
}) {
	const total = data.reduce((a, d) => a + d.value, 0);
	if (total === 0) return NO_DATA;
	return (
		<div className="flex flex-col items-center gap-4 sm:flex-row">
			<div style={{ height, width: height }} className="shrink-0" role="img" aria-label={`Donut chart: ${data.map((d) => d.name).join(", ")}`}>
				<ResponsiveContainer width="100%" height="100%">
					<PieChart>
						<Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="95%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
							{data.map((_, i) => (
								<Cell key={i} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />
							))}
						</Pie>
						<Tooltip content={<ChartTooltip format={format} />} />
					</PieChart>
				</ResponsiveContainer>
			</div>
			<ul className="w-full min-w-0 max-w-sm flex-1 space-y-1.5 text-base">
				{data.map((d, i) => (
					<li key={d.name} className="flex items-center gap-2">
						<span className="size-2.5 shrink-0 rounded-full" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
						<span className="min-w-0 flex-1 truncate">{d.name}</span>
						<span className="tabular text-muted-foreground">{format(d.value)}</span>
						<span className="tabular w-10 text-right text-muted-foreground">{Math.round((d.value / total) * 100)}%</span>
					</li>
				))}
			</ul>
		</div>
	);
}

/** A compact label and value on one row. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0">
			<dt className="text-base text-muted-foreground">{label}</dt>
			<dd className="tabular flex items-baseline gap-2 text-right text-base font-medium">
				{value}
				{hint ? <span className="text-sm font-normal text-muted-foreground">{hint}</span> : null}
			</dd>
		</div>
	);
}

export function StatList({ children, className }: { children: ReactNode; className?: string }) {
	return <dl className={cn("m-0", className)}>{children}</dl>;
}

// ---------------------------------------------------------------- table

export interface Column<T> {
	key: string;
	header: string;
	render?: (row: T) => ReactNode;
	/** Value to sort by; without it the column is not sortable. */
	sort?: (row: T) => number | string;
	align?: "left" | "right";
}

export function sortRows<T>(rows: T[], col: Column<T> | undefined, dir: "asc" | "desc"): T[] {
	if (!col?.sort) return rows;
	const get = col.sort;
	const sign = dir === "asc" ? 1 : -1;
	return [...rows].sort((a, b) => {
		const x = get(a);
		const y = get(b);
		if (typeof x === "number" && typeof y === "number") return (x - y) * sign;
		return String(x).localeCompare(String(y)) * sign;
	});
}

/** A table with sortable columns and an empty state. Scrolls sideways inside itself on phones. */
export function DataTable<T>({
	columns,
	rows,
	rowKey,
	empty,
	onRowClick,
	initialSort,
}: {
	columns: Column<T>[];
	rows: T[];
	rowKey: (row: T) => string;
	empty?: ReactNode;
	onRowClick?: (row: T) => void;
	initialSort?: { key: string; dir: "asc" | "desc" };
}) {
	const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(initialSort ?? null);
	const sorted = useMemo(() => sortRows(rows, columns.find((c) => c.key === sort?.key), sort?.dir ?? "asc"), [rows, columns, sort]);
	if (rows.length === 0) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
	return (
		<div className="-mx-1 overflow-x-auto px-1">
			<table className="w-full min-w-max border-collapse text-base">
				<thead>
					<tr className="border-b border-border text-left text-sm text-muted-foreground">
						{columns.map((c) => {
							const active = sort?.key === c.key;
							return (
								<th key={c.key} scope="col" aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined} className={cn("py-2 pr-4 font-medium last:pr-0", c.align === "right" && "text-right")}>
									{c.sort ? (
										<button
											type="button"
											onClick={() => setSort(active && sort!.dir === "desc" ? { key: c.key, dir: "asc" } : { key: c.key, dir: active ? "desc" : c.align === "right" ? "desc" : "asc" })}
											className={cn("inline-flex min-h-8 items-center gap-1 hover:text-foreground", active && "text-foreground")}
										>
											{c.header}
											<span aria-hidden className="w-3 text-xs">
												{active ? (sort!.dir === "asc" ? "^" : "v") : ""}
											</span>
										</button>
									) : (
										c.header
									)}
								</th>
							);
						})}
					</tr>
				</thead>
				<tbody>
					{sorted.map((row) => (
						<tr
							key={rowKey(row)}
							onClick={onRowClick ? () => onRowClick(row) : undefined}
							className={cn("border-b border-border last:border-b-0", onRowClick && "cursor-pointer hover:bg-secondary/60")}
						>
							{columns.map((c) => (
								<td key={c.key} className={cn("py-2.5 pr-4 align-middle last:pr-0", c.align === "right" && "tabular text-right")}>
									{c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? "")}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
