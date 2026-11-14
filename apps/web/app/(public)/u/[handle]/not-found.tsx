import { PublicShell } from "@/components/profile/public-shell";

export default function NotFound() {
	return (
		<PublicShell narrow>
			<section className="rounded-2xl border border-border bg-card p-6">
				<h1 className="text-3xl">No profile here</h1>
				<p className="mt-2 text-base text-muted-foreground">There is no public profile at this address.</p>
			</section>
		</PublicShell>
	);
}
