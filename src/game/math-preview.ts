import katex from "katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
};

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkBreaks).use(remarkMath);

let cachedSource = "";
let cachedBroken = false;

function nodeHasBrokenMath(node: MdNode): boolean {
  if (node.type === "inlineMath" || node.type === "math") {
    try {
      katex.renderToString(node.value ?? "", {
        throwOnError: true,
        displayMode: node.type === "math",
      });
    } catch {
      return true;
    }
  }
  return (node.children ?? []).some(nodeHasBrokenMath);
}

/** True when a closed math span is present but KaTeX cannot render it. */
export function markdownHasBrokenMath(source: string) {
  if (!source.includes("$")) return false;
  if (source === cachedSource) return cachedBroken;
  let broken = false;
  try {
    broken = nodeHasBrokenMath(processor.parse(source) as MdNode);
  } catch {
    broken = false;
  }
  cachedSource = source;
  cachedBroken = broken;
  return broken;
}
