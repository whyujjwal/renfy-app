import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { cn } from "@/lib/cn";

/** Lesson prose: Markdown with tables, maths and code. Links open in a new tab. */
export function Markdown({ children, className }: { children: string; className?: string }) {
	return (
		<div className={cn("rf-prose", className)}>
			<ReactMarkdown
				remarkPlugins={[remarkGfm, remarkMath]}
				rehypePlugins={[rehypeKatex]}
				components={{
					a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
				}}
			>
				{children}
			</ReactMarkdown>
		</div>
	);
}
