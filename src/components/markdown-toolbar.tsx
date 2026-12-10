import { useEffect, useRef, useState } from "react";
import { ButtonUsageDialog } from "./gadtac-markdown";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { normalizeTexDelimiters } from "../game/latex-markdown";
import { DROPDOWN_CLOSE_DELAY_MS } from "../game/dropdown";
import { useLanguage } from "../language";
import { EquationBlockButton } from "./equation-blocks";
import EditorShortcutsButton from "./editor-shortcuts-button";

export type MarkdownPatch = {
  text: string;
  start: number;
  end: number;
};

export type MarkdownPatcher = (
  value: string,
  from: number,
  to: number
) => MarkdownPatch;

export function preparePreviewMarkdown(value: string) {
  return normalizeTexDelimiters(value.replace(/<hr\s*\/?\s*>/gi, "\n\n---\n\n"));
}

function wrapInline(
  value: string,
  from: number,
  to: number,
  before: string,
  after: string,
  placeholder: string
): MarkdownPatch {
  const selected = from === to ? placeholder : value.slice(from, to);
  if (
    from >= before.length &&
    value.slice(from - before.length, from) === before &&
    value.slice(to, to + after.length) === after
  ) {
    return {
      text: value.slice(0, from - before.length) + selected + value.slice(to + after.length),
      start: from - before.length,
      end: from - before.length + selected.length,
    };
  }
  return {
    text: value.slice(0, from) + before + selected + after + value.slice(to),
    start: from + before.length,
    end: from + before.length + selected.length,
  };
}

function selectedBlock(value: string, from: number, to: number) {
  const start = value.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
  const endNl = value.indexOf("\n", Math.max(to, from));
  const end = endNl === -1 ? value.length : endNl;
  return { start, end, block: value.slice(start, end) };
}

function replaceBlock(
  value: string,
  start: number,
  end: number,
  nextBlock: string
): MarkdownPatch {
  return {
    text: value.slice(0, start) + nextBlock + value.slice(end),
    start,
    end: start + nextBlock.length,
  };
}

function insertBlock(value: string, from: number, to: number, block: string): MarkdownPatch {
  const before = value.slice(0, from);
  const prefix = before.length === 0 || before.endsWith("\n") ? "" : "\n";
  const insert = `${prefix}${block}`;
  const caret = from + insert.length;
  return {
    text: before + insert + value.slice(to),
    start: caret,
    end: caret,
  };
}

function headingPatch(level: number): MarkdownPatcher {
  const marker = `${"#".repeat(level)} `;
  return (value, from, to) => {
    const { start, end, block } = selectedBlock(value, from, to);
    const lines = block.split("\n").map((line) => {
      const stripped = line.replace(/^#{1,6}\s+/, "");
      if (line.startsWith(marker)) return stripped;
      return `${marker}${stripped}`;
    });
    return replaceBlock(value, start, end, lines.join("\n"));
  };
}

function bulletPatch(value: string, from: number, to: number): MarkdownPatch {
  const { start, end, block } = selectedBlock(value, from, to);
  const lines = block.split("\n");
  const prefixed = lines.every((line) => line.length === 0 || /^[-*]\s+/.test(line));
  const next = lines
    .map((line) => {
      if (!line) return line;
      if (prefixed) return line.replace(/^[-*]\s+/, "");
      return `- ${line.replace(/^[-*]\s+/, "").replace(/^\d+\.\s+/, "")}`;
    })
    .join("\n");
  return replaceBlock(value, start, end, next);
}

function numberedPatch(value: string, from: number, to: number): MarkdownPatch {
  const { start, end, block } = selectedBlock(value, from, to);
  const lines = block.split("\n");
  const prefixed = lines.every((line) => line.length === 0 || /^\d+\.\s+/.test(line));
  const next = lines
    .map((line, index) => {
      if (!line) return line;
      if (prefixed) return line.replace(/^\d+\.\s+/, "");
      return `${index + 1}. ${line.replace(/^[-*]\s+/, "").replace(/^\d+\.\s+/, "")}`;
    })
    .join("\n");
  return replaceBlock(value, start, end, next);
}

function quotePatch(value: string, from: number, to: number): MarkdownPatch {
  const { start, end, block } = selectedBlock(value, from, to);
  const lines = block.split("\n");
  const prefixed = lines.every((line) => line.length === 0 || /^>\s?/.test(line));
  const next = lines
    .map((line) => {
      if (!line) return prefixed ? line : "> ";
      if (prefixed) return line.replace(/^>\s?/, "");
      return `> ${line.replace(/^>\s?/, "")}`;
    })
    .join("\n");
  return replaceBlock(value, start, end, next);
}

function textFilePatch(value: string, from: number, to: number): MarkdownPatch {
  const selected = value.slice(from, to).replace(/^\n+|\n+$/g, "");
  const body = selected || "text";
  const atLineStart = from === 0 || value[from - 1] === "\n";
  const prefix = atLineStart ? "" : "\n";
  const suffix = to < value.length && value[to] !== "\n" ? "\n" : "";
  const name = "foobar";
  const open = `${prefix}${name}\`\`\`text\n`;
  const block = `${open}${body}\n\`\`\`${suffix}`;
  const nameStart = from + prefix.length;
  return {
    text: value.slice(0, from) + block + value.slice(to),
    start: nameStart,
    end: nameStart + name.length,
  };
}

function buttonPatch(value: string, from: number, to: number): MarkdownPatch {
  const selected = value.slice(from, to).replace(/\s+/g, " ").trim();
  const label = selected || "Button";
  const href = "url";
  const open = `<button href="`;
  const block = `${open}${href}" color="#1d9bf0">${label}</button>`;
  const hrefStart = from + open.length;
  return {
    text: value.slice(0, from) + block + value.slice(to),
    start: hrefStart,
    end: hrefStart + href.length,
  };
}

function codePatch(value: string, from: number, to: number): MarkdownPatch {
  const selected = value.slice(from, to);
  if (from === to || selected.includes("\n")) {
    const body = selected || "code";
    const block = `\`\`\`\n${body}\n\`\`\``;
    const start = from + 4;
    return {
      text: value.slice(0, from) + block + value.slice(to),
      start,
      end: start + body.length,
    };
  }
  return wrapInline(value, from, to, "`", "`", "code");
}

function linkPatch(value: string, from: number, to: number): MarkdownPatch {
  const selected = value.slice(from, to);
  if (/^https?:\/\//i.test(selected)) {
    const insert = `[link](${selected})`;
    return {
      text: value.slice(0, from) + insert + value.slice(to),
      start: from + 1,
      end: from + 5,
    };
  }
  const label = selected || "text";
  const insert = `[${label}](url)`;
  const urlStart = from + label.length + 3;
  return {
    text: value.slice(0, from) + insert + value.slice(to),
    start: urlStart,
    end: urlStart + 3,
  };
}

function rulePatch(value: string, from: number, to: number): MarkdownPatch {
  return insertBlock(value, from, to, "\n---\n\n");
}

export function tablePatch(rows: number, cols: number): MarkdownPatcher {
  const safeRows = Math.max(1, Math.min(8, rows));
  const safeCols = Math.max(1, Math.min(8, cols));
  return (value, from, to) => {
    const header = Array.from({ length: safeCols }, (_, index) => `Header ${index + 1}`);
    const divider = Array.from({ length: safeCols }, () => "---");
    const empty = Array.from({ length: safeCols }, () => " ");
    const lines = [
      `| ${header.join(" | ")} |`,
      `| ${divider.join(" | ")} |`,
      ...Array.from({ length: safeRows }, () => `| ${empty.join(" | ")} |`),
    ];
    return insertBlock(value, from, to, `\n${lines.join("\n")}\n`);
  };
}

const ACTIONS: Array<
  | { kind: "btn"; id: string; label: string; title: string; patch: MarkdownPatcher }
  | { kind: "gap" }
  | { kind: "table" }
> = [
  { kind: "btn", id: "bold", label: "B", title: "Bold", patch: (v, a, b) => wrapInline(v, a, b, "**", "**", "bold") },
  { kind: "btn", id: "italic", label: "I", title: "Italic", patch: (v, a, b) => wrapInline(v, a, b, "*", "*", "italic") },
  { kind: "btn", id: "underline", label: "U", title: "Underline", patch: (v, a, b) => wrapInline(v, a, b, "<u>", "</u>", "underline") },
  { kind: "btn", id: "strike", label: "S", title: "Strikethrough", patch: (v, a, b) => wrapInline(v, a, b, "~~", "~~", "text") },
  { kind: "gap" },
  { kind: "btn", id: "h1", label: "H1", title: "Heading 1", patch: headingPatch(1) },
  { kind: "btn", id: "h2", label: "H2", title: "Heading 2", patch: headingPatch(2) },
  { kind: "btn", id: "h3", label: "H3", title: "Heading 3", patch: headingPatch(3) },
  { kind: "gap" },
  { kind: "btn", id: "quote", label: "“", title: "Quote", patch: quotePatch },
  { kind: "btn", id: "code", label: "</>", title: "Code", patch: codePatch },
  { kind: "btn", id: "ul", label: "•", title: "Bullet list", patch: bulletPatch },
  { kind: "btn", id: "ol", label: "1.", title: "Numbered list", patch: numberedPatch },
  { kind: "gap" },
  { kind: "btn", id: "hr", label: "HR", title: "Horizontal rule", patch: rulePatch },
  { kind: "btn", id: "link", label: "Link", title: "Link", patch: linkPatch },
  { kind: "table" },
];

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  padding: 6px 8px;
  background: #1e1e1e;
  border-radius: 8px;
  overflow-x: auto;
`;

const MdButton = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  min-width: 32px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#3a3a3a")};
  border-radius: 6px;
  background: ${({ $active }) => ($active ? "#1d3a52" : "#252525")};
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  line-height: 1;

  &:hover {
    background: #323232;
    border-color: #5a5a5a;
  }
`;

const ToolSlot = styled.span`
  position: relative;
  display: inline-flex;
`;

const ToolHelp = styled.button`
  position: absolute;
  top: -5px;
  right: -5px;
  z-index: 1;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 1px solid #fff;
  border-radius: 999px;
  background: #0f172a;
  color: #fff;
  font-size: 10px;
  font-weight: 800;
  line-height: 12px;
  cursor: pointer;
`;

const Gap = styled.span`
  width: 1px;
  height: 18px;
  margin: 0 4px;
  background: #444;
  flex-shrink: 0;
`;

const TableWrap = styled.div`
  flex-shrink: 0;
`;

const TablePanel = styled.div<{ $top: number; $left: number }>`
  position: fixed;
  top: ${({ $top }) => $top}px;
  left: ${({ $left }) => $left}px;
  z-index: 80;
  padding: 10px;
  background: #161616;
  border: 1px solid #394a59;
  border-radius: 8px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
`;

const HoverBridge = styled.div<{ $top: number; $left: number; $width: number; $height: number }>`
  position: fixed;
  top: ${({ $top }) => $top}px;
  left: ${({ $left }) => $left}px;
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  z-index: 79;
`;

const TableHint = styled.div`
  color: #9ab;
  font-size: 12px;
  margin-bottom: 8px;
`;

const TableGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(6, 16px);
  gap: 3px;
`;

const TableCell = styled.button<{ $on: boolean }>`
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid ${({ $on }) => ($on ? "#1d9bf0" : "#555")};
  background: ${({ $on }) => ($on ? "#1d9bf0" : "#2a2a2a")};
  border-radius: 2px;
  cursor: pointer;
`;

type MarkdownToolbarProps = {
  disabled?: boolean;
  autoPair: boolean;
  onAutoPairChange: (enabled: boolean) => void;
  onApply: (patcher: MarkdownPatcher) => void;
};

const TABLE_GAP = 16;

export default function MarkdownToolbar({
  disabled,
  autoPair,
  onAutoPairChange,
  onApply,
}: MarkdownToolbarProps) {
  const { t } = useLanguage();
  const [buttonHelp, setButtonHelp] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [hover, setHover] = useState({ rows: 2, cols: 2 });
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0, bridgeTop: 0, bridgeLeft: 0, bridgeWidth: 0 });
  const tableRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);

  const placePanel = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPanelPos({
      top: rect.bottom + TABLE_GAP,
      left: rect.left,
      bridgeTop: rect.bottom,
      bridgeLeft: rect.left,
      bridgeWidth: rect.width,
    });
  };

  const openTable = () => {
    if (disabled) return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
    placePanel();
    setTableOpen(true);
  };

  const scheduleClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setTableOpen(false), DROPDOWN_CLOSE_DELAY_MS);
  };

  useEffect(() => {
    if (!tableOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (tableRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setTableOpen(false);
    };
    const onReposition = () => placePanel();
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [tableOpen]);

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  return (
    <Bar>
      {ACTIONS.map((action, index) => {
        if (action.kind === "gap") return <Gap key={`gap-${index}`} />;
        if (action.kind === "table") {
          return (
            <TableWrap
              key="table"
              ref={tableRef}
              onMouseEnter={openTable}
              onMouseLeave={scheduleClose}
            >
              <MdButton
                ref={buttonRef}
                type="button"
                $active={tableOpen}
                disabled={disabled}
                title="Table"
                onMouseDown={(event) => event.preventDefault()}
              >
                Table
              </MdButton>
              {tableOpen && !disabled
                ? createPortal(
                    <>
                      <HoverBridge
                        $top={panelPos.bridgeTop}
                        $left={panelPos.bridgeLeft}
                        $width={Math.max(panelPos.bridgeWidth, 120)}
                        $height={TABLE_GAP}
                        onMouseEnter={openTable}
                        onMouseLeave={scheduleClose}
                      />
                      <TablePanel
                        ref={panelRef}
                        $top={panelPos.top}
                        $left={panelPos.left}
                        onMouseEnter={openTable}
                        onMouseLeave={scheduleClose}
                        onMouseDown={(event) => event.preventDefault()}
                      >
                        <TableHint>
                          {hover.rows} × {hover.cols}
                        </TableHint>
                        <TableGrid>
                          {Array.from({ length: 36 }, (_, index) => {
                            const cols = (index % 6) + 1;
                            const rows = Math.floor(index / 6) + 1;
                            return (
                              <TableCell
                                key={index}
                                type="button"
                                $on={rows <= hover.rows && cols <= hover.cols}
                                title={`${rows} × ${cols}`}
                                onMouseEnter={() => setHover({ rows, cols })}
                                onClick={() => {
                                  onApply(tablePatch(rows, cols));
                                  setTableOpen(false);
                                }}
                              />
                            );
                          })}
                        </TableGrid>
                      </TablePanel>
                    </>,
                    document.body
                  )
                : null}
            </TableWrap>
          );
        }
        return (
          <span key={action.id} style={{ display: "contents" }}>
            <MdButton
              type="button"
              disabled={disabled}
              title={action.title}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onApply(action.patch)}
            >
              {action.label}
            </MdButton>
            {action.id === "code" ? (
              <MdButton
                type="button"
                disabled={disabled}
                title={t("widget.textFile")}
                aria-label={t("widget.textFile")}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onApply(textFilePatch)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 3a1 1 0 0 1 1 1v8.17l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L11 12.17V4a1 1 0 0 1 1-1z"
                  />
                  <path fill="currentColor" d="M5 19a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1z" />
                </svg>
              </MdButton>
            ) : null}
            {action.id === "code" ? (
              <ToolSlot>
                <MdButton
                  type="button"
                  disabled={disabled}
                  title={t("widget.actionButton")}
                  aria-label={t("widget.actionButton")}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onApply(buttonPatch)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <rect
                      x="3"
                      y="7"
                      width="18"
                      height="10"
                      rx="3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <path d="M8 12h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </MdButton>
                <ToolHelp
                  type="button"
                  disabled={disabled}
                  aria-label={t("widget.buttonHelpTitle")}
                  title={t("widget.buttonHelpTitle")}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setButtonHelp(true)}
                >
                  ?
                </ToolHelp>
              </ToolSlot>
            ) : null}
          </span>
        );
      })}
      <Gap />
      <MdButton
        type="button"
        $active={autoPair}
        aria-pressed={autoPair}
        disabled={disabled}
        title="Toggle auto-insert for parentheses, brackets, braces, and math delimiters"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onAutoPairChange(!autoPair)}
      >
        ()
      </MdButton>
      <EquationBlockButton disabled={disabled} onApply={onApply} />
      <EditorShortcutsButton disabled={disabled} onApply={onApply} />
      {buttonHelp ? <ButtonUsageDialog onClose={() => setButtonHelp(false)} /> : null}
    </Bar>
  );
}
