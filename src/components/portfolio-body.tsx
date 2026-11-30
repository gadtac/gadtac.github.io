import styled from "styled-components";

export type PortfolioKind = "notebook" | "list" | "spreadsheet";

export type ListItem = {
  id: string;
  text: string;
  checked: boolean;
};

export const PORTFOLIO_COLORS: Record<PortfolioKind, string> = {
  notebook: "#1d9bf0",
  spreadsheet: "#2ecc71",
  list: "#e67e22",
};

export const PORTFOLIO_LABELS: Record<PortfolioKind, string> = {
  notebook: "Notebook",
  spreadsheet: "Spreadsheet",
  list: "List",
};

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

const PageBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const PageButton = styled.button`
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
  color: #dce8f3;
  font-weight: 700;
  min-width: 7.5em;
  text-align: center;
`;

export function NotebookPageBar({
  pageIndex,
  pageCount,
  readOnly,
  onPrev,
  onNext,
  onAdd,
  onDelete,
}: {
  pageIndex: number;
  pageCount: number;
  readOnly?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onAdd: () => void;
  onDelete: () => void;
}) {
  return (
    <PageBar>
      <PageButton type="button" disabled={pageIndex <= 0} onClick={onPrev}>
        ←
      </PageButton>
      <PageLabel>
        Page {pageIndex + 1} / {pageCount}
      </PageLabel>
      <PageButton type="button" disabled={pageIndex >= pageCount - 1} onClick={onNext}>
        →
      </PageButton>
      {!readOnly && (
        <PageButton type="button" onClick={onAdd}>
          + Page
        </PageButton>
      )}
      {!readOnly && pageCount > 1 && (
        <PageButton type="button" onClick={onDelete}>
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
  align-items: center;
  gap: 10px;
`;

const ListInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  background: #141414;
  color: #fff;
  font: inherit;

  &:disabled {
    opacity: 0.7;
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
  return (
    <ListWrap>
      {items.length === 0 ? (
        <span style={{ color: "#888" }}>No items yet.</span>
      ) : (
        items.map((item, index) => (
          <ListRow key={item.id}>
            <input
              type="checkbox"
              checked={item.checked}
              disabled={readOnly}
              onChange={(event) => {
                const next = [...items];
                next[index] = { ...item, checked: event.target.checked };
                onChange(next);
              }}
            />
            <ListInput
              value={item.text}
              disabled={readOnly}
              placeholder={`Item ${index + 1}`}
              onChange={(event) => {
                const next = [...items];
                next[index] = { ...item, text: event.target.value };
                onChange(next);
              }}
            />
            {!readOnly && (
              <PageButton
                type="button"
                onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
              >
                Remove
              </PageButton>
            )}
          </ListRow>
        ))
      )}
      {!readOnly && (
        <PageButton type="button" onClick={() => onChange([...items, newListItem()])}>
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
