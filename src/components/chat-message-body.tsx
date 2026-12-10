import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import "katex/dist/katex.min.css";

const Markdown = styled.div`
  color: #fff;
  font-size: 14px;
  font-family: var(--gadtac-reading-font, inherit);
  overflow-wrap: anywhere;

  p {
    margin: 0 0 8px;
  }

  a {
    color: #4ea8ff;
    text-decoration: underline;
    font-weight: 600;
  }

  a:hover {
    color: #7cc4ff;
  }

  code {
    background: #333;
    color: #ffd700;
    padding: 2px 4px;
    border-radius: 4px;
  }
`;

const BARE_URL = /(^|[\s(])((https?:\/\/[^\s<>()]+))/g;

function linkifyMarkdown(text: string) {
  return text.replace(BARE_URL, (full, prefix: string, url: string) => {
    if (text.includes(`](${url}`) || text.includes(`](${url})`)) return full;
    return `${prefix}[${url}](${url})`;
  });
}

export function ChatMessageBody({ content }: { content: string }) {
  return (
    <Markdown>
      <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}>
        {linkifyMarkdown(content)}
      </ReactMarkdown>
    </Markdown>
  );
}
