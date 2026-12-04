import { strToU8, zipSync } from "fflate";

export type ExportableProjectKind = "notebook" | "list" | "spreadsheet" | "localProblem";
export type ProjectExportFormat = "md" | "txt" | "csv" | "xlsx" | "pdf";

export type ProjectExportData = {
  title: string;
  kind: ExportableProjectKind;
  context?: string;
  pages?: string[];
  items?: Array<{ text: string; checked: boolean }>;
  grid?: string[][];
};

function gridRows(grid: string[][] = []) {
  return grid.map((row) => row.map((cell) => String(cell ?? "")));
}

function spreadsheetMarkdown(grid: string[][]) {
  if (grid.length === 0) return "";
  const rows = gridRows(grid);
  const width = Math.max(...rows.map((row) => row.length));
  const normalized = rows.map((row) => Array.from({ length: width }, (_, index) => row[index] || ""));
  const header = normalized[0];
  const separator = header.map(() => "---");
  return [
    `| ${header.join(" | ")} |`,
    `| ${separator.join(" | ")} |`,
    ...normalized.slice(1).map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

export function projectExportContent(project: ProjectExportData, format: "md" | "txt" | "csv") {
  let content = "";
  if (project.kind === "spreadsheet") {
    const rows = gridRows(project.grid);
    content =
      format === "md"
        ? spreadsheetMarkdown(rows)
        : format === "csv"
          ? rows.map((row) => row.map(csvCell).join(",")).join("\n")
          : rows.map((row) => row.join("\t")).join("\n");
  } else if (project.kind === "list") {
    content = (project.items || [])
      .map((item) => `- [${item.checked ? "x" : " "}] ${item.text}`)
      .join("\n");
  } else if (project.kind === "notebook") {
    content = (project.pages?.length ? project.pages : [project.context || ""]).join("\n\n---\n\n");
  } else {
    content = project.context || "";
  }

  return format === "md" && project.title.trim()
    ? `# ${project.title.trim()}\n\n${content}`
    : content;
}

function csvCell(value: string) {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function safeFilename(title: string) {
  return title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_") || "project";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function spreadsheetColumnName(columnIndex: number) {
  let name = "";
  let value = columnIndex;
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function xmlEscape(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function createSpreadsheetXlsx(grid: string[][]) {
  const rows = gridRows(grid);
  const rowCount = Math.max(1, rows.length);
  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          if (!value) return "";
          const reference = `${spreadsheetColumnName(columnIndex + 1)}${rowIndex + 1}`;
          return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${spreadsheetColumnName(columnCount)}${rowCount}"/><sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, content]) => [path, strToU8(content)])
    )
  );
}

function printProject(project: ProjectExportData) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("The browser blocked the print window. Allow pop-ups and try again.");

  const content = projectExportContent(project, "txt");
  const title = project.title.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
  const escapedContent = content.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${title}</title>
        <style>
          body { color: #111; font: 12pt/1.5 sans-serif; margin: 20mm; }
          h1 { font-size: 20pt; margin: 0 0 16pt; }
          pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
          @media print { body { margin: 0; } }
        </style>
      </head>
      <body><h1>${title}</h1><pre>${escapedContent}</pre></body>
    </html>`);
  printWindow.document.close();
  window.setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 250);
}

export async function exportProject(project: ProjectExportData, format: ProjectExportFormat) {
  const filename = safeFilename(project.title);

  if (format === "pdf") {
    printProject(project);
    return;
  }

  if (format === "xlsx") {
    if (project.kind !== "spreadsheet") {
      throw new Error("XLSX export is only available for spreadsheets.");
    }
    const content = await createSpreadsheetXlsx(project.grid || []);
    downloadBlob(
      new Blob([content], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `${filename}.xlsx`
    );
    return;
  }

  const content = projectExportContent(project, format);
  const mimeType = format === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8";
  downloadBlob(new Blob([content], { type: mimeType }), `${filename}.${format}`);
}
