import ReactMarkdown, { type Options } from "react-markdown";
import { normalizeTexDelimiters } from "../game/latex-markdown";

export default function GadtacMarkdown({ children, ...rest }: Options) {
  const source = typeof children === "string" ? normalizeTexDelimiters(children) : children;
  return <ReactMarkdown {...rest}>{source}</ReactMarkdown>;
}
