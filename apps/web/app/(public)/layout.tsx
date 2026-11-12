import type { ReactNode } from "react";
import { SourceCapture } from "@/components/marketing/source-capture";

// Public pages bring their own look; this group only keeps them out of the signed-in shell
// and notes where a first-time visitor came from.
export default function PublicLayout({ children }: { children: ReactNode }) {
	return (
		<>
			<SourceCapture />
			{children}
		</>
	);
}
