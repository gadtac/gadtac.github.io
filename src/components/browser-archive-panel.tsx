import { useMemo, useState } from "react";
import styled from "styled-components";
import { useLanguage, type TranslationKey } from "../language";
import { applyActiveAesthetics } from "../game/aesthetics";
import {
  ARCHIVE_GROUPS,
  applyArchive,
  collectBrowserEntries,
  countGroups,
  downloadArchive,
  parseArchive,
  type ArchiveGroupId,
  type BrowserArchive,
} from "../game/browser-archive";

const Stack = styled.div`
  display: grid;
  gap: 14px;
`;

const Block = styled.div`
  display: grid;
  gap: 8px;
`;

const Heading = styled.h3`
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: #c5d6ea;
`;

const Toggle = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  color: #e8eef6;
  font-weight: 700;
  cursor: pointer;

  &[data-disabled="true"] {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const Button = styled.button`
  justify-self: start;
  border: 0;
  border-radius: 14px;
  padding: 10px 14px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  color: #0b2418;
  background: linear-gradient(180deg, #d4b45a 0%, #b8943c 100%);

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const FileButton = styled.label`
  width: fit-content;
  border-radius: 14px;
  padding: 10px 14px;
  background: #243044;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
`;

const Help = styled.p`
  margin: 0;
  color: #9aa4af;
  font-size: 13px;
  line-height: 1.45;
`;

const ErrorText = styled.p`
  margin: 0;
  color: #ff8a8a;
  font-size: 13px;
`;

const GROUP_LABEL: Record<ArchiveGroupId, TranslationKey> = {
  aesthetics: "archive.group.aesthetics",
  language: "archive.group.language",
  font: "archive.group.font",
  drafts: "archive.group.drafts",
  editor: "archive.group.editor",
  widgets: "archive.group.widgets",
  hints: "archive.group.hints",
  notices: "archive.group.notices",
  session: "archive.group.session",
  other: "archive.group.other",
};

function selectedSet(flags: Record<ArchiveGroupId, boolean>) {
  return new Set(ARCHIVE_GROUPS.filter((id) => flags[id]));
}

function exportCounts() {
  const counts = countGroups(collectBrowserEntries());
  counts.aesthetics = Math.max(1, counts.aesthetics);
  return counts;
}

export function BrowserArchivePanel() {
  const { t } = useLanguage();
  const [present, setPresent] = useState(exportCounts);
  const [exportFlags, setExportFlags] = useState<Record<ArchiveGroupId, boolean>>(() => {
    const counts = exportCounts();
    return Object.fromEntries(ARCHIVE_GROUPS.map((id) => [id, counts[id] > 0])) as Record<ArchiveGroupId, boolean>;
  });
  const [incoming, setIncoming] = useState<BrowserArchive | null>(null);
  const [importFlags, setImportFlags] = useState<Record<ArchiveGroupId, boolean> | null>(null);
  const [error, setError] = useState("");

  const importCounts = useMemo(
    () => (incoming ? countGroups(incoming) : null),
    [incoming]
  );

  const toggle = (
    flags: Record<ArchiveGroupId, boolean>,
    setFlags: (next: Record<ArchiveGroupId, boolean>) => void,
    counts: Record<ArchiveGroupId, number>,
    id: ArchiveGroupId
  ) => {
    if (counts[id] <= 0) return;
    setFlags({ ...flags, [id]: !flags[id] });
  };

  const allOn = (counts: Record<ArchiveGroupId, number>, flags: Record<ArchiveGroupId, boolean>) =>
    ARCHIVE_GROUPS.every((id) => counts[id] <= 0 || flags[id]);

  return (
    <Stack>
      <Block>
        <Heading>{t("archive.export")}</Heading>
        <Toggle>
          <input
            type="checkbox"
            checked={allOn(present, exportFlags)}
            onChange={(event) => {
              const next = event.target.checked;
              setExportFlags(
                Object.fromEntries(ARCHIVE_GROUPS.map((id) => [id, next && present[id] > 0])) as Record<
                  ArchiveGroupId,
                  boolean
                >
              );
            }}
          />
          {t("archive.selectAll")}
        </Toggle>
        {ARCHIVE_GROUPS.map((id) => (
          <Toggle key={id} data-disabled={present[id] <= 0}>
            <input
              type="checkbox"
              checked={exportFlags[id] && present[id] > 0}
              disabled={present[id] <= 0}
              onChange={() => toggle(exportFlags, setExportFlags, present, id)}
            />
            {t(GROUP_LABEL[id])} ({t("archive.keys", { count: present[id] })})
          </Toggle>
        ))}
        <Button
          type="button"
          disabled={!ARCHIVE_GROUPS.some((id) => exportFlags[id] && present[id] > 0)}
          onClick={() => {
            setPresent(exportCounts());
            downloadArchive(selectedSet(exportFlags));
          }}
        >
          {t("archive.download")}
        </Button>
      </Block>

      <Block>
        <Heading>{t("archive.import")}</Heading>
        <Help>{t("archive.importHelp")}</Help>
        <FileButton>
          {t("archive.chooseFile")}
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void file.text().then((text) => {
                const archive = parseArchive(text);
                if (!archive) {
                  setIncoming(null);
                  setImportFlags(null);
                  setError(t("archive.invalid"));
                  return;
                }
                const counts = countGroups(archive);
                setIncoming(archive);
                setImportFlags(
                  Object.fromEntries(ARCHIVE_GROUPS.map((id) => [id, counts[id] > 0])) as Record<
                    ArchiveGroupId,
                    boolean
                  >
                );
                setError("");
              });
            }}
          />
        </FileButton>
        {incoming && importFlags && importCounts ? (
          <>
            <Toggle>
              <input
                type="checkbox"
                checked={allOn(importCounts, importFlags)}
                onChange={(event) => {
                  const next = event.target.checked;
                  setImportFlags(
                    Object.fromEntries(ARCHIVE_GROUPS.map((id) => [id, next && importCounts[id] > 0])) as Record<
                      ArchiveGroupId,
                      boolean
                    >
                  );
                }}
              />
              {t("archive.selectAll")}
            </Toggle>
            {ARCHIVE_GROUPS.filter((id) => importCounts[id] > 0).map((id) => (
              <Toggle key={id}>
                <input
                  type="checkbox"
                  checked={importFlags[id]}
                  onChange={() => toggle(importFlags, setImportFlags, importCounts, id)}
                />
                {t(GROUP_LABEL[id])} ({t("archive.keys", { count: importCounts[id] })})
              </Toggle>
            ))}
            <Button
              type="button"
              disabled={!ARCHIVE_GROUPS.some((id) => importFlags[id] && importCounts[id] > 0)}
              onClick={() => {
                try {
                  applyArchive(incoming, selectedSet(importFlags));
                  applyActiveAesthetics();
                  window.location.reload();
                } catch (applyError) {
                  console.error(applyError);
                  setError(t("aesthetics.storageError"));
                }
              }}
            >
              {t("archive.apply")}
            </Button>
          </>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Block>
    </Stack>
  );
}
