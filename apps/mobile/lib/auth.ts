import { Platform } from "react-native";
import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

export const isWeb = Platform.OS === "web";

// On a phone the session lives in the secure store and travels as a cookie header.
// In Expo web the browser keeps the cookie itself, so no storage plugin is needed.
export const authClient = createAuthClient({
	baseURL: API_URL,
	plugins: isWeb
		? [adminClient()]
		: [adminClient(), expoClient({ scheme: "renfy", storagePrefix: "renfy", storage: SecureStore })],
	fetchOptions: isWeb ? { credentials: "include" } : undefined,
});

/** The stored session cookie for API calls from a phone. Empty on web. */
export async function sessionCookie(): Promise<string> {
	if (isWeb) return "";
	const getCookie = (authClient as unknown as { getCookie?: () => Promise<string> }).getCookie;
	return getCookie ? await getCookie() : "";
}
