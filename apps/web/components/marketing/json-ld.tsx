import { ldText, type Ld } from "@/lib/structured-data";

/** Structured data for search engines and AI assistants. It shows nothing on the page. */
export function JsonLd({ data }: { data: Ld | Ld[] }) {
	return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldText(data) }} />;
}
