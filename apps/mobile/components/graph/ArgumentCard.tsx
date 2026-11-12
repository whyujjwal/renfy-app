import { View } from "react-native";
import { Card, Text } from "@/components/ui";
import { Chip } from "@/components/settings/parts";

export interface ArgumentIdea {
	id: string;
	name: string;
}

/**
 * One argument, laid out as on the web: the ideas it starts from, "lead to", then the idea they
 * arrive at in the primary colour. The ideas wrap as chips, and each one opens its own page.
 */
export function ArgumentCard({ premises, conclusion, onOpen }: { premises: readonly ArgumentIdea[]; conclusion: ArgumentIdea; onOpen: (id: string) => void }) {
	return (
		<Card accessibilityLabel={`${premises.map((p) => p.name).join(" and ")} lead to ${conclusion.name}`}>
			<View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
				{premises.map((p) => (
					<Chip key={p.id} label={p.name} onPress={() => onOpen(p.id)} />
				))}
				<Text variant="small" tone="muted">
					lead to
				</Text>
				<Chip label={conclusion.name} emphasis onPress={() => onOpen(conclusion.id)} />
			</View>
		</Card>
	);
}
