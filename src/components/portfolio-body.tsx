import { useEffect, useState, type ReactNode } from "react";
import ReactMarkdown from "./gadtac-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import styled from "styled-components";
import "katex/dist/katex.min.css";

export type PortfolioKind = "notebook" | "list" | "spreadsheet" | "flashcard";
export type PortfolioItemKind = PortfolioKind | "localProblem";

export type ListItem = {
  id: string;
  text: string;
  checked: boolean;
};

export type Flashcard = {
  id: string;
  front: string;
  back: string;
};

export const PORTFOLIO_COLORS: Record<PortfolioItemKind, string> = {
  notebook: "#1d9bf0",
  spreadsheet: "#2ecc71",
  list: "#e67e22",
  flashcard: "#ec4899",
  localProblem: "#a855f7",
};

export const PORTFOLIO_LABELS: Record<PortfolioItemKind, string> = {
  notebook: "Notebook",
  spreadsheet: "Spreadsheet",
  list: "List",
  flashcard: "Flashcard",
  localProblem: "Local problem",
};

export function asPortfolioKind(value: unknown): PortfolioKind {
  return value === "list" || value === "spreadsheet" || value === "flashcard" ? value : "notebook";
}

export function emptyGrid(rows = 8, cols = 8): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
}

export function newListItem(text = ""): ListItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text,
    checked: false,
  };
}

export function newFlashcard(): Flashcard {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    front: "",
    back: "",
  };
}

export function parseFlashcards(value: unknown): Flashcard[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const data = entry as Partial<Flashcard>;
    return {
      id: typeof data.id === "string" && data.id ? data.id : newFlashcard().id,
      front: typeof data.front === "string" ? data.front : "",
      back: typeof data.back === "string" ? data.back : "",
    };
  });
}

const PageBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

export const PageButton = styled.button`
  padding: 6px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #1e1e1e;
  color: #fff;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const PageLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #dce8f3;
  font-weight: 700;
`;

const PageNumberInput = styled.input`
  width: 3.2em;
  padding: 4px 6px;
  border: 1px solid #3a4a59;
  border-radius: 6px;
  background: #141414;
  color: #fff;
  font: inherit;
  font-weight: 700;
  text-align: center;

  &:disabled {
    opacity: 0.7;
  }
`;

export function NotebookPageBar({
  pageIndex,
  pageCount,
  readOnly,
  onPrev,
  onNext,
  onGoToPage,
  onSetPageCount,
  onAdd,
  onDelete,
  pageLabel,
  showPages = true,
  trailing,
}: {
  pageIndex: number;
  pageCount: number;
  readOnly?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onGoToPage: (index: number) => void;
  onSetPageCount: (count: number) => void;
  onAdd: () => void;
  onDelete: () => void;
  pageLabel?: string;
  showPages?: boolean;
  trailing?: ReactNode;
}) {
  const [nText, setNText] = useState(String(pageIndex + 1));
  const [mText, setMText] = useState(String(pageCount));

  useEffect(() => {
    setNText(String(pageIndex + 1));
  }, [pageIndex]);

  useEffect(() => {
    setMText(String(pageCount));
  }, [pageCount]);

  const commitN = () => {
    const parsed = Number.parseInt(nText, 10);
    if (!Number.isFinite(parsed)) {
      setNText(String(pageIndex + 1));
      return;
    }
    const next = Math.min(Math.max(1, Math.floor(parsed)), Math.max(1, pageCount));
    onGoToPage(next - 1);
    setNText(String(next));
  };

  const commitM = () => {
    const parsed = Number.parseInt(mText, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setMText(String(pageCount));
      return;
    }
    const next = Math.min(500, Math.floor(parsed));
    onSetPageCount(next);
    setMText(String(next));
  };

  return (
    <PageBar>
      {showPages ? (
      <>
      <PageButton type="button" disabled={Boolean(pageLabel) || pageIndex <= 0} onClick={onPrev}>
        ←
      </PageButton>
      {pageLabel ? (
        <PageLabel>{pageLabel}</PageLabel>
      ) : (
      <PageLabel>
        Page
        <PageNumberInput
          type="number"
          min={1}
          max={pageCount}
          value={nText}
          disabled={readOnly}
          aria-label="Current page"
          onChange={(event) => setNText(event.target.value)}
          onBlur={commitN}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitN();
            }
          }}
        />
        /
        <PageNumberInput
          type="number"
          min={1}
          max={500}
          value={mText}
          disabled={readOnly}
          aria-label="Page count"
          onChange={(event) => setMText(event.target.value)}
          onBlur={commitM}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitM();
            }
          }}
        />
      </PageLabel>
      )}
      <PageButton type="button" disabled={Boolean(pageLabel) || pageIndex >= pageCount - 1} onClick={onNext}>
        →
      </PageButton>
      {!readOnly && (
        <PageButton type="button" disabled={Boolean(pageLabel)} onClick={onAdd}>
          New Page
        </PageButton>
      )}
      </>
      ) : null}
      {trailing}
      {showPages && !readOnly && pageCount > 1 && (
        <PageButton type="button" disabled={Boolean(pageLabel)} onClick={onDelete}>
          Delete page
        </PageButton>
      )}
    </PageBar>
  );
}

const ListWrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 240px;
  padding: 12px;
  background: #1e1e1e;
  border-radius: 8px;
`;

const ListRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
`;

const ListPreview = styled.div`
  flex: 1;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid #2a3846;
  border-radius: 8px;
  background: #141414;
  color: #e8edf2;
  line-height: 1.55;
  overflow-wrap: anywhere;

  p, ul, ol, pre, blockquote, h1, h2, h3, h4 {
    margin: 0 0 0.4em;
  }

  p:last-child,
  ul:last-child,
  ol:last-child {
    margin-bottom: 0;
  }

  code {
    background: #2a2a2a;
    color: #ffd700;
    padding: 1px 4px;
    border-radius: 4px;
  }

  .katex {
    font-size: 1.05em;
  }
`;

const ListSource = styled.textarea`
  flex: 1;
  min-width: 0;
  min-height: 72px;
  resize: vertical;
  padding: 8px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #141414;
  color: #fff;
  font: inherit;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;

  &:disabled {
    opacity: 0.7;
  }
`;

const IconButton = styled.button`
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #1e1e1e;
  color: #dce8f3;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;

  &:hover {
    background: #2a2a2a;
  }
`;

const SheetWrap = styled.div`
  overflow: auto;
  min-height: 240px;
  max-height: min(62vh, 720px);
  padding: 8px;
  background: #1e1e1e;
  border-radius: 8px;
`;

const SheetTable = styled.table`
  border-collapse: collapse;
  min-width: 100%;

  th,
  td {
    border: 1px solid #3a4a59;
    padding: 0;
  }

  th {
    color: #9eacba;
    font-size: 11px;
    font-weight: 700;
    text-align: center;
    padding: 4px 8px;
    background: #151b22;
  }
`;

const CellInput = styled.input`
  width: 120px;
  min-width: 80px;
  padding: 8px;
  border: 0;
  background: transparent;
  color: #fff;
  font: inherit;

  &:disabled {
    opacity: 0.75;
  }
`;

const AddRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`;

export function ListEditor({
  items,
  readOnly,
  onChange,
}: {
  items: ListItem[];
  readOnly?: boolean;
  onChange: (items: ListItem[]) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const updateItem = (index: number, patch: Partial<ListItem>) => {
    const next = [...items];
    next[index] = { ...items[index], ...patch };
    onChange(next);
  };

  return (
    <ListWrap>
      {items.length === 0 ? (
        <span style={{ color: "#888" }}>No items yet.</span>
      ) : (
        items.map((item, index) => {
          const editing = !readOnly && editingId === item.id;
          return (
            <ListRow key={item.id}>
              <input
                type="checkbox"
                checked={item.checked}
                disabled={readOnly}
                aria-label={`Item ${index + 1}`}
                onChange={(event) => updateItem(index, { checked: event.target.checked })}
              />
              {editing ? (
                <ListSource
                  value={item.text}
                  autoFocus
                  placeholder={`Item ${index + 1}`}
                  onChange={(event) => updateItem(index, { text: event.target.value })}
                />
              ) : (
                <ListPreview>
                  {item.text.trim() ? (
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {item.text}
                    </ReactMarkdown>
                  ) : (
                    <span style={{ color: "#666" }}>Empty item</span>
                  )}
                </ListPreview>
              )}
              {!readOnly && (
                <IconButton
                  type="button"
                  aria-label={editing ? "Done editing" : "Edit item"}
                  title={editing ? "Done" : "Edit"}
                  onClick={() => setEditingId(editing ? null : item.id)}
                >
                  {editing ? "✓" : "✎"}
                </IconButton>
              )}
              {!readOnly && (
                <PageButton
                  type="button"
                  onClick={() => {
                    if (editingId === item.id) setEditingId(null);
                    onChange(items.filter((entry) => entry.id !== item.id));
                  }}
                >
                  Remove
                </PageButton>
              )}
            </ListRow>
          );
        })
      )}
      {!readOnly && (
        <PageButton
          type="button"
          onClick={() => {
            const created = newListItem();
            onChange([...items, created]);
            setEditingId(created.id);
          }}
        >
          Add item
        </PageButton>
      )}
    </ListWrap>
  );
}

export function SpreadsheetEditor({
  grid,
  readOnly,
  onChange,
}: {
  grid: string[][];
  readOnly?: boolean;
  onChange: (grid: string[][]) => void;
}) {
  const cols = grid[0]?.length ?? 0;

  const setCell = (row: number, col: number, value: string) => {
    onChange(grid.map((entry, r) => (r === row ? entry.map((cell, c) => (c === col ? value : cell)) : entry)));
  };

  return (
    <div>
      <SheetWrap>
        <SheetTable>
          <thead>
            <tr>
              <th />
              {Array.from({ length: cols }, (_, index) => (
                <th key={index}>{String.fromCharCode(65 + (index % 26))}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <th>{rowIndex + 1}</th>
                {row.map((cell, colIndex) => (
                  <td key={colIndex}>
                    <CellInput
                      value={cell}
                      disabled={readOnly}
                      onChange={(event) => setCell(rowIndex, colIndex, event.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </SheetTable>
      </SheetWrap>
      {!readOnly && (
        <AddRow>
          <PageButton
            type="button"
            onClick={() => onChange([...grid, Array.from({ length: cols }, () => "")])}
          >
            Add row
          </PageButton>
          <PageButton
            type="button"
            disabled={cols >= 26}
            onClick={() => onChange(grid.map((row) => [...row, ""]))}
          >
            Add column
          </PageButton>
        </AddRow>
      )}
    </div>
  );
}
