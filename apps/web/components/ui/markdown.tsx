import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Children, isValidElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { RichBlock } from "@/components/rich/rich-block";
import { CodeFrame } from "./code-frame";
import { isRichLanguage } from "@/lib/rich-render";

/** A fenced block: a picture for smiles and abc, else the code in a frame with its language and a copy button. */
function Fence({ children }: { children?: ReactNode }) {
	const child = Children.toArray(children)[0];
	if (!isValidElement(child)) return <pre>{children}</pre>;
	const props = child.props as { className?: string; children?: ReactNode };
	const language = /language-([\w+#-]+)/.exec(props.className ?? "")?.[1];
	const code = Children.toArray(props.children).join("").replace(/\n$/, "");
	if (isRichLanguage(language)) return <RichBlock language={language} source={code} />;
	return <CodeFrame code={code} language={language} />;
}

/** Lesson prose: Markdown with tables, maths and code. Links open in a new tab. */
export function Markdown({ children, className }: { children: string; className?: string }) {
	return (
		<div className={cn("rf-prose", className)}>
			<ReactMarkdown
				remarkPlugins={[remarkGfm, remarkMath]}
				rehypePlugins={[rehypeKatex]}
				components={{
					a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
					pre: ({ node: _node, children }) => <Fence>{children}</Fence>,
				}}
			>
				{children}
			</ReactMarkdown>
		</div>
	);
}
