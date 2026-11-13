import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack, SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ApiProvider } from "@renfy/client/react";
import { api } from "@/lib/api";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { useAccount } from "@/lib/session";
import { Button, Text } from "@/components/ui";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
	const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } }));
	return (
		<GestureHandlerRootView style={{ flex: 1 }}>
			<SafeAreaProvider>
				<QueryClientProvider client={queryClient}>
					<ApiProvider client={api}>
						<Themed />
					</ApiProvider>
				</QueryClientProvider>
			</SafeAreaProvider>
		</GestureHandlerRootView>
	);
}

/** Reads the learner's theme setting, then gates the screens on sign-in and the first run. */
function Themed() {
	const account = useAccount();
	return (
		<ThemeProvider preference={account.me?.settings.theme}>
			<Gate account={account} />
		</ThemeProvider>
	);
}

function Gate({ account }: { account: ReturnType<typeof useAccount> }) {
	const { colors, scheme } = useTheme();
	const { signedIn, onboarded, sessionPending, meLoading, meError } = account;
	const ready = !sessionPending && !meLoading;

	useEffect(() => {
		if (ready) void SplashScreen.hideAsync();
	}, [ready]);

	if (!ready) {
		return (
			<View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
				<ActivityIndicator color={colors.primary} />
			</View>
		);
	}
	if (signedIn && meError) {
		return (
			<View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: colors.background }}>
				<Text variant="heading">Renfy cannot be reached</Text>
				<Text variant="muted" style={{ textAlign: "center" }}>
					Check your connection and try again.
				</Text>
				<Button title="Try again" onPress={() => account.refetchMe()} />
			</View>
		);
	}
	return (
		<>
			<StatusBar style={scheme === "dark" ? "light" : "dark"} />
			<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
				<Stack.Protected guard={!signedIn}>
					<Stack.Screen name="(auth)" />
				</Stack.Protected>
				<Stack.Protected guard={signedIn && !onboarded}>
					<Stack.Screen name="welcome" />
				</Stack.Protected>
				<Stack.Protected guard={signedIn && onboarded}>
					<Stack.Screen name="(tabs)" />
					<Stack.Screen name="chat/[id]" />
					<Stack.Screen name="track/[id]" />
					<Stack.Screen name="tracks/add" />
					<Stack.Screen name="tracks/curated/[id]" />
					<Stack.Screen name="recall" />
					<Stack.Screen name="sessions" />
					<Stack.Screen name="cards" />
					<Stack.Screen name="background" />
					<Stack.Screen name="graph/index" />
					<Stack.Screen name="graph/[id]" />
					<Stack.Screen name="week" />
					<Stack.Screen name="settings" />
					<Stack.Screen name="own-ai" />
				</Stack.Protected>
			</Stack>
		</>
	);
}
