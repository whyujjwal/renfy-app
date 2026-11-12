import { Tabs } from "expo-router";
import { BookOpen, CalendarCheck, ChartNoAxesColumn, CircleUser, NotebookPen } from "lucide-react-native";
import { useTheme } from "@/lib/theme";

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
			<Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: ({ color, size }) => <CalendarCheck color={color} size={size} /> }} />
			<Tabs.Screen name="tracks" options={{ title: "Tracks", tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} /> }} />
			<Tabs.Screen name="notebook" options={{ title: "Notebook", tabBarIcon: ({ color, size }) => <NotebookPen color={color} size={size} /> }} />
			<Tabs.Screen name="progress" options={{ title: "Progress", tabBarIcon: ({ color, size }) => <ChartNoAxesColumn color={color} size={size} /> }} />
			<Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color, size }) => <CircleUser color={color} size={size} /> }} />
		</Tabs>
	);
}
