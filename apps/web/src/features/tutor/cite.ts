import { splitCitations } from "@budlearn/contracts";

/** The parts of a parsed Markdown tree used here. */
interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  children?: MarkdownNode[];
}

export const CITATION_LINK = "#source-";

/** Turns [2] into a link to source 2. Works on parsed text, so code like list[2] is left alone. */
export function remarkCitations({ numbers }: { numbers: number[] }) {
  const cite = (text: string): MarkdownNode[] =>
    splitCitations(text).flatMap((part): MarkdownNode[] => {
      if (typeof part === "string") return [{ type: "text", value: part }];
      if (!part.every((number) => numbers.includes(number))) return [{ type: "text", value: `[${part.join(", ")}]` }];
      return part.map((number) => ({
        type: "link",
        url: `${CITATION_LINK}${number}`,
        children: [{ type: "text", value: String(number) }],
      }));
    });
  const visit = (node: MarkdownNode) => {
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child) =>
      child.type === "text" && child.value ? cite(child.value) : [child],
    );
    node.children.forEach(visit);
  };
  return visit;
}
