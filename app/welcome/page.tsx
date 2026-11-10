import { TopBar } from "@/components/top-bar";
import { WelcomeFlow } from "@/components/welcome/welcome-flow";
import { welcomeData } from "@/src/server";

// Re-read on every visit: the shelf shrinks as tracks are added.
export const dynamic = "force-dynamic";

export default function WelcomeRoute() {
	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Welcome</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-6 sm:px-6">
					<WelcomeFlow data={welcomeData()} />
				</div>
			</main>
		</div>
	);
}
