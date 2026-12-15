import { useEffect, useState } from "react";
import styled from "styled-components";
import { useLanguage, type TranslationKey } from "../language";
import {
  EXPORT_FORMATS,
  type ExportableProjectKind,
  type ProjectExportFormat,
} from "../game/project-export";
import { readExportFormats, writeExportFormats } from "../game/export-formats";

const Popover = styled.div`
  position: absolute;
  z-index: 30;
  right: 0;
  top: calc(100% + 8px);
  width: min(320px, 80vw);
  display: grid;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: #161b22;
  border: 1px solid #3a4654;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
`;

const Row = styled.label`
  display: grid;
  grid-template-columns: 1fr 110px;
  gap: 8px;
  align-items: center;
  color: #dce7f2;
  font-size: 13px;
`;

const Select = styled.select`
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid #3a4654;
  background: #10161c;
  color: #fff;
`;

const KIND_LABEL: Record<ExportableProjectKind, TranslationKey> = {
  notebook: "notes.kindNotebook",
  list: "notes.kindList",
  spreadsheet: "notes.kindSpreadsheet",
  localProblem: "notes.kindLocalProblem",
  flashcard: "notes.kindFlashcard",
};

const FORMAT_LABEL: Record<ProjectExportFormat, TranslationKey> = {
  md: "notes.exportMd",
  txt: "notes.exportTxt",
  csv: "notes.exportCsv",
  xlsx: "notes.exportXlsx",
  pdf: "notes.exportPdf",
  pptx: "notes.exportPptx",
};

export function ExportFormatPopover({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const [formats, setFormats] = useState(readExportFormats);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Popover role="dialog" aria-label={t("notes.exportFormats")}>
      {(Object.keys(EXPORT_FORMATS) as ExportableProjectKind[]).map((kind) => (
        <Row key={kind}>
          {t(KIND_LABEL[kind])}
          <Select
            value={formats[kind]}
            aria-label={t(KIND_LABEL[kind])}
            onChange={(event) => {
              const next = {
                ...formats,
                [kind]: event.target.value as ProjectExportFormat,
              };
              setFormats(next);
              writeExportFormats(next);
            }}
          >
            {EXPORT_FORMATS[kind].map((format) => (
              <option key={format} value={format}>
                {t(FORMAT_LABEL[format])}
              </option>
            ))}
          </Select>
        </Row>
      ))}
    </Popover>
  );
}
