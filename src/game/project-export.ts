import { strToU8, zipSync } from "fflate";

export type ExportableProjectKind = "notebook" | "list" | "spreadsheet" | "localProblem" | "flashcard";
export type ProjectExportFormat = "md" | "txt" | "csv" | "xlsx" | "pdf" | "pptx";

export type ProjectExportData = {
  title: string;
  kind: ExportableProjectKind;
  context?: string;
  pages?: string[];
  items?: Array<{ text: string; checked: boolean }>;
  grid?: string[][];
  cards?: Array<{ front: string; back: string }>;
};

export const EXPORT_FORMATS: Record<ExportableProjectKind, ProjectExportFormat[]> = {
  notebook: ["md", "txt", "pdf"],
  list: ["md", "txt", "pdf"],
  spreadsheet: ["xlsx", "csv", "txt", "pdf"],
  localProblem: ["md", "txt", "pdf"],
  flashcard: ["pptx", "md", "txt", "pdf"],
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
  } else if (project.kind === "flashcard") {
    content = (project.cards || [])
      .map((card, index) => `## ${index + 1}\n\n${card.front}\n\n---\n\n${card.back}`)
      .join("\n\n");
  } else if (project.kind === "notebook" || project.kind === "localProblem") {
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

function pptSlide(front: string, back: string, index: number) {
  const text = (value: string) => xmlEscape(value).replace(/\n/g, "</a:t></a:r></a:p><a:p><a:r><a:rPr lang=\"ko-KR\" dirty=\"0\"/><a:t>");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="${index * 2 + 2}" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="365760"/><a:ext cx="8229600" cy="1371600"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR" sz="3200" b="1" dirty="0"/><a:t>${text(front)}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="${index * 2 + 3}" name="Body"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="2011680"/><a:ext cx="8229600" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR" sz="2000" dirty="0"/><a:t>${text(back)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

export function createFlashcardPptx(cards: Array<{ front: string; back: string }>) {
  const slides = cards.length > 0 ? cards : [{ front: "", back: "" }];
  const slideIds = slides.map((_, index) => `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`).join("");
  const slideRels = slides
    .map((_, index) => `<Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`)
    .join("");
  const overrides = slides
    .map((_, index) => `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)
    .join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides}</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
    "ppt/presentation.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst>${slideIds}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${slideRels}</Relationships>`,
  };
  slides.forEach((card, index) => {
    files[`ppt/slides/slide${index + 1}.xml`] = pptSlide(card.front, card.back, index);
  });
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)])));
}

export async function projectFile(project: ProjectExportData, format: ProjectExportFormat) {
  const filename = safeFilename(project.title);
  if (format === "pptx") {
    return {
      name: `${filename}.pptx`,
      data: createFlashcardPptx(project.cards || []),
      mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };
  }
  if (format === "xlsx") {
    return {
      name: `${filename}.xlsx`,
      data: await createSpreadsheetXlsx(project.grid || []),
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }
  if (format === "pdf") {
    const content = projectExportContent(project, "txt");
    const html = `<!doctype html><meta charset="utf-8"><title>${xmlEscape(project.title)}</title><pre>${xmlEscape(content)}</pre>`;
    return { name: `${filename}.html`, data: strToU8(html), mime: "text/html;charset=utf-8" };
  }
  const textFormat = format === "csv" ? "csv" : format === "md" ? "md" : "txt";
  const content = projectExportContent(project, textFormat);
  return {
    name: `${filename}.${textFormat}`,
    data: strToU8(content),
    mime: textFormat === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8",
  };
}

export function zipFiles(files: Array<{ name: string; data: Uint8Array }>, downloadName: string) {
  const used = new Map<string, number>();
  const entries: Record<string, Uint8Array> = {};
  files.forEach((file) => {
    const count = used.get(file.name) || 0;
    used.set(file.name, count + 1);
    const name = count === 0 ? file.name : file.name.replace(/(\.[^.]+)?$/, `-${count}$1`);
    entries[name] = file.data;
  });
  downloadBlob(new Blob([zipSync(entries)]), downloadName);
}

export async function exportProject(project: ProjectExportData, format: ProjectExportFormat) {
  const filename = safeFilename(project.title);

  if (format === "pdf") {
    printProject(project);
    return;
  }

  if (format === "pptx") {
    const file = await projectFile(project, "pptx");
    downloadBlob(new Blob([file.data], { type: file.mime }), file.name);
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
