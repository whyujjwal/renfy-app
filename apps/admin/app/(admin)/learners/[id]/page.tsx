import { LearnerDetailPage } from "@/components/pages/learner-detail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return <LearnerDetailPage id={id} />;
}
