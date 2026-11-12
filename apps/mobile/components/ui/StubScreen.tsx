import { Card } from "./Card";
import { Screen } from "./Screen";
import { Stage } from "./Stage";
import { Text } from "./Text";

/** Placeholder body used until a screen is built. */
export function StubScreen({ title, back, tabs }: { title: string; back?: boolean; tabs?: boolean }) {
	return (
		<Screen back={back} tabs={tabs}>
			<Stage title={title} />
			<Card>
				<Text variant="muted">This screen is being built.</Text>
			</Card>
		</Screen>
	);
}
