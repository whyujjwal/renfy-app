import * as Haptics from "expo-haptics";

/** A small tick when a section is finished. Quietly does nothing where haptics do not exist. */
export function tick(): void {
	try {
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
	} catch {
		// no haptics here
	}
}

export function light(): void {
	try {
		void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
	} catch {
		// no haptics here
	}
}
