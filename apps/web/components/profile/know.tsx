import { ArrowRight } from "lucide-react";
import type { PublicGraph, PublicProfile } from "@renfy/core/profile";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { clip, count, graphParts } from "./model";
import { Section, Sub } from "./section";

/** About how wide one letter is in each label face, in the graph's own units: enough to keep a name inside the box. */
const IDEA_CHAR = 9.2;
const CHAPTER_CHAR = 10;
const EDGE = 8;

function box(g: PublicGraph): { w: number; h: number } {
	return { w: Number.isFinite(g.w) && g.w > 0 ? g.w : 1000, h: Number.isFinite(g.h) && g.h > 0 ? g.h : 640 };
}

/**
 * The knowledge graph as one inline SVG: lines, then dots sized by how many lines meet them, a name
 * beside the most linked idea of each group, the chapter names, and the newest idea in pink with a
 * ring. Names have a halo of the panel's colour so they read over the lines. Every dot has its name
 * in a tooltip. No script.
 */
function GraphFigure({ g }: { g: PublicGraph }) {
	const { w, h } = box(g);
	const { dots, edges } = graphParts(g);
	const side = (x: number, text: string, char: number): "start" | "end" => (x + 14 + Array.from(text).length * char > w - EDGE ? "end" : "start");
	return (
		<div className="pf-graph overflow-hidden rounded-2xl bg-[var(--pf-graph)] shadow-[inset_0_0_0_1px_rgb(6_44_64/.06)]">
			<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Knowledge graph: ${count(g.ideas, "idea")}`} className="block h-auto w-full">
				<g>
					{edges.map((e, i) => (
						<line key={i} className="pf-edge" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
					))}
				</g>
				<g>
					{dots.map((d) => {
						const fill = d.newest ? "fill-now" : d.top ? "fill-foreground" : d.d >= 3 ? "fill-brand" : d.d === 2 ? "fill-[color-mix(in_srgb,var(--rf-brand)_60%,var(--rf-card))]" : "fill-card stroke-brand [stroke-width:1.4]";
						return (
							<circle key={d.i} cx={d.x} cy={d.y} r={d.newest ? 9 : d.r} className={fill}>
								<title>{clip(d.name, 120)}</title>
							</circle>
						);
					})}
					{dots
						.filter((d) => d.newest)
						.map((d) => (
							<circle key={`ring-${d.i}`} cx={d.x} cy={d.y} r={17} className="fill-none stroke-now [stroke-opacity:.55] [stroke-width:1.5]" />
						))}
				</g>
				<g>
					{g.labels.map((l, i) => {
						const text = clip(l.text, 32);
						const half = (Array.from(text).length * CHAPTER_CHAR) / 2;
						const anchor = l.x - half < EDGE ? "start" : l.x + half > w - EDGE ? "end" : "middle";
						const x = anchor === "start" ? Math.max(EDGE, l.x - half) : anchor === "end" ? Math.min(w - EDGE, l.x + half) : l.x;
						if (!Number.isFinite(x) || !Number.isFinite(l.y)) return null;
						return (
							<text key={`c-${i}`} className="pf-chapter" x={x} y={l.y} textAnchor={anchor}>
								{text}
							</text>
						);
					})}
					{dots
						.filter((d) => d.top || d.newest)
						.map((d) => {
							const text = clip(d.name, 28);
							const a = side(d.x, text, IDEA_CHAR);
							return (
								<text key={`n-${d.i}`} className="pf-idea" x={a === "start" ? d.x + d.r + 6 : d.x - d.r - 6} y={d.y + 5} textAnchor={a}>
									{text}
								</text>
							);
						})}
				</g>
			</svg>
		</div>
	);
}

function Areas({ areas }: { areas: NonNullable<PublicProfile["areas"]> }) {
	const most = Math.max(1, ...areas.map((a) => a.ideas));
	return (
		<div>
			<Sub>By area</Sub>
			<ul>
				{areas.map((a, i) => (
					<li key={`${a.name}-${i}`} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 border-t border-border py-[9px] text-[14.5px] first:border-t-0 first:pt-0">
						<span>{a.name}</span>
						<span aria-hidden="true" className="h-1.5 overflow-hidden rounded-[3px] bg-border">
							<span className="block h-full rounded-[3px] bg-brand" style={{ width: `${Math.max(2, Math.round((a.ideas / most) * 100))}%` }} />
						</span>
						<span className="text-right font-mono text-[12px] text-muted-foreground">{count(a.ideas, "idea")}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function Argument({ argument }: { argument: NonNullable<PublicProfile["argument"]> }) {
	return (
		<div>
			<Sub>One argument from the graph</Sub>
			<div className="rounded-[14px] border border-border px-[18px] py-4 text-[14px]">
				<ol className="grid gap-2">
					{argument.premises.map((p, i) => (
						<li key={i} className="grid grid-cols-[20px_1fr] gap-2 text-muted-foreground">
							<span className="pt-0.5 font-mono text-[12px] text-muted-foreground/80">{i + 1}</span>
							<span>{p}</span>
						</li>
					))}
				</ol>
				<p className="mt-3 grid grid-cols-[20px_1fr] gap-2 border-t border-border pt-3 text-[15px] font-medium leading-[1.4]">
					<ArrowRight aria-hidden="true" className="mt-[3px] size-4 text-brand" />
					<span>{argument.conclusion}</span>
				</p>
			</div>
		</div>
	);
}

/**
 * What I know: the graph on its tinted panel, and beside it the areas, the topics covered most
 * thoroughly and the one argument the learner chose. Any part that is missing leaves no gap.
 */
export function KnowSection({ data }: { data: PublicProfile }) {
	const g = data.graph && data.graph.nodes.length > 0 ? data.graph : null;
	const areas = data.areas && data.areas.length > 0 ? data.areas : null;
	const topics = data.topics && data.topics.length > 0 ? data.topics : null;
	const argument = data.argument && data.argument.premises.length > 0 ? data.argument : null;
	if (!g && !areas && !topics && !argument) return null;
	const side = [
		areas ? <Areas key="areas" areas={areas} /> : null,
		topics ? (
			<div key="topics">
				<Sub>Covered most thoroughly</Sub>
				<ul className="flex flex-wrap gap-1.5">
					{topics.map((t, i) => (
						<li key={`${t}-${i}`}>
							<Chip className="h-6 border border-border py-0 text-foreground">{t}</Chip>
						</li>
					))}
				</ul>
			</div>
		) : null,
		argument ? <Argument key="argument" argument={argument} /> : null,
	].filter(Boolean);
	const sessions = data.numbers?.sessions;
	return (
		<Section title="What I know" note={g ? "Each dot is one idea learned in a session. Lines join ideas that one argument uses together." : undefined}>
			<div className={cn("grid gap-10", g && side.length > 0 ? "@min-[1024px]:grid-cols-[1.62fr_1fr]" : "@min-[1024px]:grid-cols-[repeat(auto-fit,minmax(0,1fr))]")}>
				{g ? (
					<div className="min-w-0">
						<GraphFigure g={g} />
						<p className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[13.5px] text-muted-foreground">
							<span>
								<b className="font-semibold text-foreground">{count(g.ideas, "idea")}</b>
								{g.arguments > 0 ? (
									<>
										{" and "}
										<b className="font-semibold text-foreground">{count(g.arguments, "argument")}</b>
									</>
								) : null}
								{sessions ? `, from ${count(sessions, "session")}` : ""}
							</span>
							<span className="@max-[639px]:hidden">Hover a dot for the idea&apos;s name</span>
						</p>
					</div>
				) : null}
				{side.length > 0 ? <div className="min-w-0 space-y-7">{side}</div> : null}
			</div>
		</Section>
	);
}
