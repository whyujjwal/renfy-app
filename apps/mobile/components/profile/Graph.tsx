import { View } from "react-native";
import Svg, { Circle, G, Line, Text as SvgText } from "react-native-svg";
import type { PublicGraph } from "@renfy/core/profile";
import { useTheme } from "@/lib/theme";
import { count, graphParts, labelAnchor, PROFILE_INK } from "./model";

/** About how wide one letter of a chapter name is at this size, in the graph's own units. */
const CHAPTER_CHAR = 17;

/**
 * The knowledge graph as one SVG: lines, then dots sized by how many lines meet them, the chapter names,
 * and the newest idea in pink with a ring. Chapter names have a halo of the panel's colour so they read
 * over the lines (react-native-svg has no paint-order, so the halo is a second text drawn underneath).
 * Idea names are not drawn on a phone; the web hides them at this width too.
 */
export function GraphFigure({ g }: { g: PublicGraph }) {
	const { colors, scheme, fonts } = useTheme();
	const panel = PROFILE_INK[scheme].graph;
	const w = Number.isFinite(g.w) && g.w > 0 ? g.w : 1000;
	const h = Number.isFinite(g.h) && g.h > 0 ? g.h : 640;
	const { dots, edges } = graphParts(g);
	return (
		<View style={{ borderRadius: 16, overflow: "hidden", backgroundColor: panel, aspectRatio: w / h }} accessible accessibilityRole="image" accessibilityLabel={`Knowledge graph: ${count(g.ideas, "idea")}`}>
			<Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
				<G>
					{edges.map((e, i) => (
						<Line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={colors.foreground} strokeOpacity={0.26} strokeWidth={2.6} />
					))}
				</G>
				<G>
					{dots.map((d) => {
						if (d.newest) return <Circle key={d.i} cx={d.x} cy={d.y} r={9} fill={colors.now} />;
						if (d.top) return <Circle key={d.i} cx={d.x} cy={d.y} r={d.r} fill={colors.foreground} />;
						if (d.d >= 3) return <Circle key={d.i} cx={d.x} cy={d.y} r={d.r} fill={colors.brand} />;
						if (d.d === 2) return <Circle key={d.i} cx={d.x} cy={d.y} r={d.r} fill={colors.brand} fillOpacity={0.6} />;
						return <Circle key={d.i} cx={d.x} cy={d.y} r={d.r} fill={colors.card} stroke={colors.brand} strokeWidth={1.4} />;
					})}
					{dots
						.filter((d) => d.newest)
						.map((d) => (
							<Circle key={`ring-${d.i}`} cx={d.x} cy={d.y} r={17} fill="none" stroke={colors.now} strokeOpacity={0.55} strokeWidth={1.5} />
						))}
				</G>
				<G>
					{g.labels.map((l, i) => {
						const at = labelAnchor(l, w, CHAPTER_CHAR);
						if (!at) return null;
						return (
							<G key={`c-${i}`}>
								<SvgText x={at.x} y={at.y} textAnchor={at.anchor} fontFamily={fonts.ui} fontSize={30} fontWeight="600" fill={panel} stroke={panel} strokeWidth={10} strokeLinejoin="round">
									{at.text}
								</SvgText>
								<SvgText x={at.x} y={at.y} textAnchor={at.anchor} fontFamily={fonts.ui} fontSize={30} fontWeight="600" fill={colors.foreground} fillOpacity={0.55}>
									{at.text}
								</SvgText>
							</G>
						);
					})}
				</G>
			</Svg>
		</View>
	);
}
