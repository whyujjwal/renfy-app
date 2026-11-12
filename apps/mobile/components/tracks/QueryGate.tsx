import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import type { UseQueryResult } from "@tanstack/react-query";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** Shows a spinner while loading and a calm retry card when a read fails; otherwise the page. */
export function QueryGate<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
	const { colors } = useTheme();
	if (query.data !== undefined) return <>{children(query.data)}</>;
	if (query.isError) {
		return (
			<View style={{ gap: 10, paddingVertical: 24, alignItems: "flex-start" }}>
				<Text variant="heading">This did not load</Text>
				<Text variant="muted">Check your connection and try again.</Text>
				<Button title="Try again" variant="secondary" onPress={() => void query.refetch()} />
			</View>
		);
	}
	return (
		<View style={{ paddingVertical: 48, alignItems: "center" }} accessibilityLabel="Loading">
			<ActivityIndicator color={colors.primary} />
		</View>
	);
}
