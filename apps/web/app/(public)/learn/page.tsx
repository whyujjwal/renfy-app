import type { Metadata } from "next";
import { fetchPublicConfig } from "@/components/marketing/config";
import { LearnIndex } from "@/components/marketing/learn";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
	title: "Study plans for Python, SQL, maths and machine learning | Renfy",
	description:
		"Eleven ready-made tracks built on free books, courses and videos: Python, JavaScript, SQL, Git, algorithms, linear algebra, calculus, statistics, machine learning, deep learning and economics. One section a day, with a tutor and spaced reviews.",
	path: "/learn",
});

export default async function Page() {
	return <LearnIndex config={await fetchPublicConfig()} />;
}
