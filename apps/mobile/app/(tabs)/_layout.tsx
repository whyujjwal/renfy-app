import { Tabs } from "expo-router";
import { BookOpen, CircleUser, MessagesSquare, Waypoints } from "lucide-react-native";
import { useTheme } from "@/lib/theme";

/** Four tabs: Tracks is home, then the learner's sessions, their knowledge graph and their profile. */
export default function TabsLayout() {
	const { colors, fonts } = useTheme();
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarActiveTintColor: colors.primary,
				tabBarInactiveTintColor: colors.mutedForeground,
				tabBarLabelStyle: { fontFamily: fonts.ui, fontSize: 11.5, fontWeight: "600" },
				tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, minHeight: 56 },
				tabBarItemStyle: { minHeight: 48 },
				sceneStyle: { backgroundColor: colors.background },
			}}
		>
			<Tabs.Screen name="index" options={{ title: "Tracks", tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} /> }} />
			<Tabs.Screen name="sessions" options={{ title: "Sessions", tabBarIcon: ({ color, size }) => <MessagesSquare color={color} size={size} /> }} />
			<Tabs.Screen name="graph" options={{ title: "Graph", tabBarIcon: ({ color, size }) => <Waypoints color={color} size={size} /> }} />
			<Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color, size }) => <CircleUser color={color} size={size} /> }} />
		</Tabs>
	);
}
