import type { Metadata } from "next";
import { ChatView } from "@/components/chat";

export const metadata: Metadata = { title: "Session" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return <ChatView key={id} chatId={id} />;
}
