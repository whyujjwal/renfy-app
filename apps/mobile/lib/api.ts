import { Platform } from "react-native";
import { fetch as expoFetch } from "expo/fetch";
import { createApiClient } from "@renfy/client";
import { API_URL, isWeb, sessionCookie } from "./auth";

const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

export const api = createApiClient({
	baseUrl: API_URL,
	platform,
	// expo/fetch streams response bodies (the tutor's replies) on a phone; Expo web uses the browser's fetch.
	fetch: isWeb ? undefined : (expoFetch as unknown as typeof fetch),
	credentials: isWeb ? "include" : "omit",
	headers: async () => {
		const cookie = await sessionCookie();
		const headers: Record<string, string> = {};
		if (cookie) headers.cookie = cookie;
		return headers;
	},
});
