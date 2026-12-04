export function serializeSpreadsheetGrid(grid: string[][]) {
  return grid
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell ?? "");
          return /[",\r\n]/.test(value) || value.trim() !== value
            ? `"${value.replace(/"/g, '""')}"`
            : value;
        })
        .join(",")
    )
    .join("\n");
}

export function parseSpreadsheetGrid(value: unknown): string[][] {
  if (Array.isArray(value)) {
    return value.map((row) =>
      Array.isArray(row)
        ? row.map((cell) => (typeof cell === "string" ? cell : ""))
        : []
    );
  }
  if (typeof value !== "string" || value.length === 0) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (quoted) {
      if (character === '"') {
        if (value[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (character === "\r" && value[index + 1] === "\n") index += 1;
    } else {
      cell += character;
    }
  }

  if (cell.length > 0 || row.length > 0 || value.endsWith(",")) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
