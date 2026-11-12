import { Image } from "expo-image";
import type { EquipmentName } from "@renfy/tokens";

// React Native needs every picture as a static require, so this map lists them all.
const SOURCES: Record<EquipmentName, number> = {
	cards: require("@renfy/tokens/assets/gym/cards.webp"),
	book: require("@renfy/tokens/assets/gym/book.webp"),
	cube: require("@renfy/tokens/assets/gym/cube.webp"),
	dumbbell: require("@renfy/tokens/assets/gym/dumbbell.webp"),
	"kettlebell-cobalt": require("@renfy/tokens/assets/gym/kettlebell-cobalt.webp"),
	"kettlebell-coral": require("@renfy/tokens/assets/gym/kettlebell-coral.webp"),
	"kettlebell-mint": require("@renfy/tokens/assets/gym/kettlebell-mint.webp"),
	"kettlebell-violet": require("@renfy/tokens/assets/gym/kettlebell-violet.webp"),
	"kettlebell-sun": require("@renfy/tokens/assets/gym/kettlebell-sun.webp"),
	"kettlebell-ghost": require("@renfy/tokens/assets/gym/kettlebell-ghost.webp"),
	"book-closed-cobalt": require("@renfy/tokens/assets/gym/book-closed-cobalt.webp"),
	"book-closed-coral": require("@renfy/tokens/assets/gym/book-closed-coral.webp"),
	"book-closed-mint": require("@renfy/tokens/assets/gym/book-closed-mint.webp"),
	"book-closed-violet": require("@renfy/tokens/assets/gym/book-closed-violet.webp"),
	"book-closed-sun": require("@renfy/tokens/assets/gym/book-closed-sun.webp"),
	notebook: require("@renfy/tokens/assets/gym/notebook.webp"),
	pencil: require("@renfy/tokens/assets/gym/pencil.webp"),
	stopwatch: require("@renfy/tokens/assets/gym/stopwatch.webp"),
};

export function Equipment({ kind, size = 72 }: { kind: EquipmentName; size?: number }) {
	return <Image source={SOURCES[kind]} style={{ width: size, height: size }} contentFit="contain" accessible={false} />;
}
