import {
  EXPORT_FORMATS,
  type ExportableProjectKind,
  type ProjectExportFormat,
} from "./project-export";

const STORAGE_KEY = "gadtac-export-formats";

const DEFAULTS: Record<ExportableProjectKind, ProjectExportFormat> = {
  notebook: "md",
  list: "md",
  spreadsheet: "xlsx",
  localProblem: "md",
  flashcard: "pptx",
};

export function readExportFormats() {
  const formats = { ...DEFAULTS };
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, unknown>;
    (Object.keys(DEFAULTS) as ExportableProjectKind[]).forEach((kind) => {
      const value = raw[kind];
      if (typeof value === "string" && EXPORT_FORMATS[kind].includes(value as ProjectExportFormat)) {
        formats[kind] = value as ProjectExportFormat;
      }
    });
  } catch {
    return formats;
  }
  return formats;
}

export function writeExportFormats(formats: Record<ExportableProjectKind, ProjectExportFormat>) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(formats));
}
