import ReactMarkdown, { type Options } from "react-markdown";
import { isValidElement, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import styled from "styled-components";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { useLanguage } from "../language";
import { normalizeTexDelimiters } from "../game/latex-markdown";
import { parseSiteLink, remarkSiteLinks } from "../game/site-link";
import SiteLinkWidget from "./site-link-widget";
import TextFileWidget from "./text-file-widget";

const ActionButton = styled.a`
  &&& {
    display: inline-flex;
    align-items: center;
    margin: 0.15rem 0.3rem 0.15rem 0;
    padding: 0.35rem 0.8rem;
    border-radius: 999px;
    border: none;
    color: #fff;
    font: inherit;
    font-weight: 700;
    line-height: 1.2;
    margin: 0;
    text-decoration: none;
    cursor: pointer;
  }

  &&&:hover,
  &&&:visited,
  &&&:active,
  &&&:focus {
    color: #fff;
    text-decoration: none;
  }
`;

const MessageBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);
`;

const MessagePanel = styled.div`
  width: min(640px, 100%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid #314152;
  border-radius: 12px;
  background: #121820;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
`;

const MessageBar = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const MessageClose = styled.button`
  padding: 6px 10px;
  border: 1px solid #3b82f6;
  border-radius: 999px;
  background: #172033;
  color: #dbeafe;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
`;

const MessageScroll = styled.div`
  max-height: 320px;
  overflow: auto;
  padding: 12px;
  border: 1px solid #243140;
  border-radius: 8px;
  background: #0d1218;
  color: #e8edf2;
  font-size: 14px;
  line-height: 1.6;

  p {
    margin: 0 0 0.7em;
  }

  p:last-child {
    margin-bottom: 0;
  }

  ul,
  ol {
    margin: 0.3em 0 0.7em;
    padding-left: 1.2em;
  }

  code {
    font-family: ui-monospace, "Courier New", monospace;
    color: #fde68a;
  }

  pre {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`;

const ButtonShell = styled.span`
  position: relative;
  display: inline-flex;
  vertical-align: middle;
  margin: 0.45rem 0.45rem 0.15rem 0;
`;

const HelpMark = styled.button`
  position: absolute;
  top: -7px;
  right: -7px;
  z-index: 1;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid #fff;
  border-radius: 999px;
  background: #0f172a;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  line-height: 14px;
  cursor: pointer;
`;

function fenceMarker(line: string) {
  const match = /^( {0,3})(`{3,}|~{3,})/.exec(line);
  return match ? match[2][0] : "";
}

function closingFence(line: string, fence: string) {
  const match = /^( {0,3})(`{3,}|~{3,})[ \t]*$/.exec(line);
  return Boolean(match && match[2][0] === fence && match[2].length >= 3);
}

/**
 * `a```text` opens a text-file fence whose download name is a.txt.
 * `name```body``` ` is the same fence on one line.
 * A closing ``` ends the file even when it sits at the end of a content line,
 * so the text after it stays visible.
 * Rewrite either form into a normal ```text fence before markdown parsing.
 */
export function promoteNamedTextFences(source: string) {
  const lines = source.split("\n");
  const out: string[] = [];
  let plainFence = "";
  let named: { indent: string; name: string; body: string[] } | null = null;

  const flushNamed = () => {
    if (!named) return;
    out.push(`${named.indent}\`\`\`text ${named.name}`);
    if (named.body.length > 0) out.push(named.body.join("\n"));
    out.push(`${named.indent}\`\`\``);
    named = null;
  };

  for (const line of lines) {
    if (plainFence) {
      if (closingFence(line, plainFence)) plainFence = "";
      out.push(line);
      continue;
    }
    if (named) {
      if (closingFence(line, "`")) {
        flushNamed();
        continue;
      }
      const ended = /^(.*?)```[ \t]*$/.exec(line);
      if (ended) {
        if (ended[1].length > 0) named.body.push(ended[1]);
        flushNamed();
        continue;
      }
      named.body.push(line);
      continue;
    }
    const marker = fenceMarker(line);
    if (marker) {
      plainFence = marker;
      out.push(line);
      continue;
    }
    const sameLine = /^( {0,3})([^\s`]+)```(.*?)```[ \t]*$/.exec(line);
    if (sameLine) {
      out.push(`${sameLine[1]}\`\`\`text ${sameLine[2]}`);
      if (sameLine[3].length > 0) out.push(sameLine[3]);
      out.push(`${sameLine[1]}\`\`\``);
      continue;
    }
    const opened = /^( {0,3})([^\s`]+)```text[ \t]*$/.exec(line);
    if (opened) {
      named = { indent: opened[1], name: opened[2], body: [] };
      continue;
    }
    out.push(line);
  }
  flushNamed();
  return out.join("\n");
}

/**
 * A line of only "-" or "=" under a paragraph is a setext heading underline,
 * so one dash turns the paragraph above into a large heading. Keep "#"
 * headings, and keep "---" as a horizontal rule.
 */
export function neutralizeSetextHeadings(source: string) {
  const lines = source.split("\n");
  const out: string[] = [];
  let fence = "";
  for (const line of lines) {
    const marker = fenceMarker(line);
    if (marker) {
      if (!fence) fence = marker;
      else if (line.trim().startsWith(fence)) fence = "";
      out.push(line);
      continue;
    }
    if (fence) {
      out.push(line);
      continue;
    }
    const underline = /^( {0,3})(=+|-+)[ \t]*$/.exec(line);
    const previous = out.length > 0 ? out[out.length - 1] : "";
    if (underline && previous.trim().length > 0) {
      const marks = underline[2];
      if (marks.startsWith("-") && marks.length >= 3) {
        out.push("");
        out.push(line);
        continue;
      }
      out.push(line.replace(/-/g, "\\-").replace(/=/g, "\\="));
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

type MarkdownNode = {
  type: string;
  lang?: string | null;
  meta?: string | null;
  children?: MarkdownNode[];
  data?: { hProperties?: Record<string, string> };
};

function textFilename(meta: string) {
  const cleaned = meta.trim().replace(/[\\/:*?"<>|]/g, "").slice(0, 80);
  if (!cleaned) return "foobar.txt";
  return /\.txt$/i.test(cleaned) ? cleaned : `${cleaned}.txt`;
}

function remarkTextFiles() {
  return (tree: MarkdownNode) => {
    const walk = (node: MarkdownNode) => {
      if (node.type === "code" && node.lang === "text") {
        node.data = {
          ...node.data,
          hProperties: {
            ...node.data?.hProperties,
            dataFilename: textFilename(node.meta ?? ""),
          },
        };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

function readTextFile(children: ReactNode): { name: string; text: string } | null {
  const nodes = Array.isArray(children) ? children : [children];
  for (const node of nodes) {
    if (!isValidElement(node)) continue;
    const props = node.props as {
      className?: string;
      children?: ReactNode;
      dataFilename?: string;
      "data-filename"?: string;
    };
    const className = props.className ?? "";
    if (!className.split(/\s+/).includes("language-text")) continue;
    return {
      name: textFilename(props.dataFilename || props["data-filename"] || "foobar.txt"),
      text: nodeText(props.children).replace(/\n$/, ""),
    };
  }
  return null;
}

function buttonAttr(attrs: string, name: string) {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`,
    "i",
  ).exec(attrs);
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}

function safeButtonHref(raw: string) {
  const href = raw.trim();
  if (!href || href === "url") return "";
  if (href.startsWith("/") && !href.startsWith("//") && !href.includes("..")) return href;
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return href;
  return "";
}

function safeButtonColor(raw: string) {
  const color = raw.trim();
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  if (/^[a-z]{3,20}$/i.test(color)) return color;
  return "#1d9bf0";
}

function buttonMessage(raw: string) {
  return raw
    .replace(/&#10;|&#13;/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function promoteButtons(source: string) {
  const lines = source.split("\n");
  const out: string[] = [];
  let fence = "";
  let buffer: string[] = [];
  const flush = () => {
    if (!buffer.length) return;
    out.push(
      buffer.join("\n").replace(/<button\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/button>/gi, (_match, rawAttrs, label) => {
        const attrs = String(rawAttrs ?? "");
        const payload = encodeURIComponent(
          JSON.stringify({
            href: safeButtonHref(buttonAttr(attrs, "href") || buttonAttr(attrs, "link")),
            color: safeButtonColor(buttonAttr(attrs, "color")),
            title: buttonAttr(attrs, "title"),
            message: buttonMessage(buttonAttr(attrs, "message")),
          }),
        );
        const text = String(label).replace(/\s+/g, " ").trim().replace(/[\[\]]/g, "") || "Button";
        return `[${text}](#gadtac-button=${payload})`;
      }),
    );
    buffer = [];
  };
  for (const line of lines) {
    const marker = fenceMarker(line);
    if (!fence && marker) {
      flush();
      fence = marker;
      out.push(line);
      continue;
    }
    if (fence) {
      out.push(line);
      if (closingFence(line, fence)) fence = "";
      continue;
    }
    buffer.push(line);
  }
  flush();
  return out.join("\n");
}

function readButtonLink(href?: string) {
  const marker = "#gadtac-button=";
  const index = href?.indexOf(marker) ?? -1;
  if (!href || index < 0) return null;
  try {
    const encoded = href.slice(index + marker.length);
    const data = JSON.parse(
      encoded.startsWith("%") ? decodeURIComponent(encoded) : encoded,
    ) as {
      href?: string;
      color?: string;
      title?: string;
      message?: string;
    };
    return {
      href: safeButtonHref(data.href ?? ""),
      color: safeButtonColor(data.color ?? ""),
      title: data.title ?? "",
      message: typeof data.message === "string" ? data.message : "",
    };
  } catch {
    return null;
  }
}

function RichText({ text }: { text: string }) {
  return (
    <GadtacMarkdown
      remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
      rehypePlugins={[rehypeKatex]}
    >
      {text}
    </GadtacMarkdown>
  );
}

function ButtonChrome({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!help) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelp(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [help]);

  return (
    <ButtonShell>
      {children}
      <HelpMark
        type="button"
        aria-label={t("widget.buttonHelpTitle")}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setHelp(true);
        }}
      >
        ?
      </HelpMark>
      {help
        ? createPortal(
            <MessageBackdrop onMouseDown={() => setHelp(false)}>
              <MessagePanel
                role="dialog"
                aria-modal="true"
                aria-label={t("widget.buttonHelpTitle")}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <MessageBar>
                  <MessageClose type="button" onClick={() => setHelp(false)}>
                    {t("widget.close")}
                  </MessageClose>
                </MessageBar>
                <MessageScroll>
                  <RichText text={t("widget.buttonHelp")} />
                </MessageScroll>
              </MessagePanel>
            </MessageBackdrop>,
            document.body,
          )
        : null}
    </ButtonShell>
  );
}

function MarkdownButton({
  href,
  color,
  title,
  message,
  children,
}: {
  href: string;
  color: string;
  title: string;
  message: string;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const style = { background: color, color: "#fff", textDecoration: "none" };
  const popup =
    open && message
      ? createPortal(
          <MessageBackdrop onMouseDown={() => setOpen(false)}>
            <MessagePanel
              role="dialog"
              aria-modal="true"
              aria-label={title || undefined}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <MessageBar>
                <MessageClose type="button" onClick={() => setOpen(false)}>
                  {t("widget.close")}
                </MessageClose>
              </MessageBar>
              <MessageScroll>
                <RichText text={message} />
              </MessageScroll>
            </MessagePanel>
          </MessageBackdrop>,
          document.body,
        )
      : null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (message.trim()) {
    return (
      <ButtonChrome>
        <ActionButton
          as="button"
          type="button"
          style={style}
          title={title || undefined}
          onClick={() => setOpen(true)}
        >
          {children}
        </ActionButton>
        {popup}
      </ButtonChrome>
    );
  }
  if (!href) {
    return (
      <ButtonChrome>
        <ActionButton as="span" style={style} title={title || undefined}>
          {children}
        </ActionButton>
      </ButtonChrome>
    );
  }
  if (href.startsWith("/")) {
    return (
      <ButtonChrome>
        <ActionButton as={Link} to={href} style={style} title={title || undefined}>
          {children}
        </ActionButton>
      </ButtonChrome>
    );
  }
  return (
    <ButtonChrome>
      <ActionButton
        href={href}
        style={style}
        title={title || undefined}
        target={/^https?:/i.test(href) ? "_blank" : undefined}
        rel={/^https?:/i.test(href) ? "noreferrer" : undefined}
      >
        {children}
      </ActionButton>
    </ButtonChrome>
  );
}

function nodeText(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map((child) => nodeText(child)).join("");
  if (children && typeof children === "object" && "props" in children) {
    const props = (children as { props?: { children?: ReactNode } }).props;
    return nodeText(props?.children);
  }
  return "";
}

export default function GadtacMarkdown({ children, remarkPlugins, components, ...rest }: Options) {
  const source =
    typeof children === "string"
      ? neutralizeSetextHeadings(
          promoteNamedTextFences(promoteButtons(normalizeTexDelimiters(children))),
        )
      : children;
  const plugins = Array.isArray(remarkPlugins) ? remarkPlugins : [];
  return (
    <ReactMarkdown
      {...rest}
      remarkPlugins={[...plugins, remarkTextFiles, remarkSiteLinks]}
      components={{
        ...components,
        pre: ({ children: preChildren }) => {
          const file = readTextFile(preChildren);
          if (file) return <TextFileWidget name={file.name} text={file.text} />;
          const Fallback = components?.pre;
          if (Fallback) return <Fallback>{preChildren}</Fallback>;
          return <pre>{preChildren}</pre>;
        },
        a: ({ href, children: linkChildren, title }) => {
          const button = readButtonLink(href);
          if (button) {
            return (
              <MarkdownButton
                href={button.href}
                color={button.color}
                title={button.title || title || ""}
                message={button.message}
              >
                {linkChildren}
              </MarkdownButton>
            );
          }
          const site = parseSiteLink(href ?? "");
          if (site) return <SiteLinkWidget link={site} hint={nodeText(linkChildren)} />;
          const Fallback = components?.a;
          if (Fallback) {
            return (
              <Fallback href={href} title={title}>
                {linkChildren}
              </Fallback>
            );
          }
          return (
            <a href={href} title={title}>
              {linkChildren}
            </a>
          );
        },
      }}
    >
      {source}
    </ReactMarkdown>
  );
}
