import { View } from "react-native";
import { ArrowRight } from "lucide-react-native";
import type { PublicProfile } from "@renfy/core/profile";
import { Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { GraphFigure } from "./Graph";
import { count } from "./model";
import { HAIR, Section, Sub, Tag } from "./parts";

function Bold({ children }: { children: string }) {
	const { colors } = useTheme();
	return <Text style={{ fontWeight: "600", color: colors.foreground }}>{children}</Text>;
}

function Areas({ areas }: { areas: NonNullable<PublicProfile["areas"]> }) {
	const { colors } = useTheme();
	const most = Math.max(1, ...areas.map((a) => a.ideas));
	return (
		<View>
			<Sub>By area</Sub>
			{areas.map((a, i) => (
				<View key={`${a.name}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, paddingTop: i === 0 ? 0 : 9, borderTopWidth: i === 0 ? 0 : HAIR, borderTopColor: colors.border }}>
					<Text style={{ width: 96, fontSize: 14.5 }} numberOfLines={2}>
						{a.name}
					</Text>
					<View style={{ flex: 1, height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: colors.border }}>
						<View style={{ width: `${Math.max(2, Math.round((a.ideas / most) * 100))}%`, height: 6, borderRadius: 3, backgroundColor: colors.brand }} />
					</View>
					<Text variant="mono" style={{ fontSize: 12, textAlign: "right" }}>
						{count(a.ideas, "idea")}
					</Text>
				</View>
			))}
		</View>
	);
}

function Argument({ argument }: { argument: NonNullable<PublicProfile["argument"]> }) {
	const { colors } = useTheme();
	return (
		<View>
			<Sub>One argument from the graph</Sub>
			<View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 16 }}>
				<View style={{ gap: 8 }}>
					{argument.premises.map((p, i) => (
						<View key={i} style={{ flexDirection: "row", gap: 8 }}>
							<Text variant="mono" style={{ width: 20, paddingTop: 2, fontSize: 12 }}>
								{i + 1}
							</Text>
							<Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.mutedForeground }}>{p}</Text>
						</View>
					))}
				</View>
				<View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: HAIR, borderTopColor: colors.border, flexDirection: "row", gap: 8 }}>
					<View style={{ width: 20, paddingTop: 3 }}>
						<ArrowRight size={16} color={colors.brand} />
					</View>
					<Text style={{ flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "500" }}>{argument.conclusion}</Text>
				</View>
			</View>
		</View>
	);
}

/**
 * What I know: the graph on its tinted panel, then the areas, the topics covered most thoroughly and the
 * one argument the learner chose. Any part that is missing leaves no gap.
 */
export function KnowSection({ data }: { data: PublicProfile }) {
	const { colors } = useTheme();
	const g = data.graph && data.graph.nodes.length > 0 ? data.graph : null;
	const areas = data.areas && data.areas.length > 0 ? data.areas : null;
	const topics = data.topics && data.topics.length > 0 ? data.topics : null;
	const argument = data.argument && data.argument.premises.length > 0 ? data.argument : null;
	if (!g && !areas && !topics && !argument) return null;
	const side = [
		areas ? <Areas key="areas" areas={areas} /> : null,
		topics ? (
			<View key="topics">
				<Sub>Covered most thoroughly</Sub>
				<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
					{topics.map((t, i) => (
						<Tag key={`${t}-${i}`} label={t} maxWidth={300} />
					))}
				</View>
			</View>
		) : null,
		argument ? <Argument key="argument" argument={argument} /> : null,
	].filter(Boolean);
	const sessions = data.numbers?.sessions;
	return (
		<Section title="What I know" note={g ? "Each dot is one idea learned in a session. Lines join ideas that one argument uses together." : undefined}>
			<View style={{ gap: 28 }}>
				{g ? (
					<View>
						<GraphFigure g={g} />
						<Text style={{ marginTop: 12, fontSize: 13.5, lineHeight: 19, color: colors.mutedForeground }}>
							<Bold>{count(g.ideas, "idea")}</Bold>
							{g.arguments > 0 ? (
								<>
									{" and "}
									<Bold>{count(g.arguments, "argument")}</Bold>
								</>
							) : null}
							{sessions ? `, from ${count(sessions, "session")}` : ""}
						</Text>
					</View>
				) : null}
				{side}
			</View>
		</Section>
	);
}
