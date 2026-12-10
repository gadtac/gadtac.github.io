import { useEffect, useState } from "react";
import { useLanguage } from "../language";
import { createPortal } from "react-dom";
import styled from "styled-components";
import type { MarkdownPatcher } from "./markdown-toolbar";
import {
  newEditorShortcutId,
  readEditorShortcuts,
  writeEditorShortcuts,
  type EditorShortcut,
} from "../game/editor-shortcuts";

const Trigger = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  height: 30px;
  padding: 0 8px;
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#3a3a3a")};
  border-radius: 6px;
  background: ${({ $active }) => ($active ? "#1d3a52" : "#252525")};
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.55);
`;

const Dialog = styled.div`
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  width: min(860px, 100%);
  height: min(640px, calc(100vh - 48px));
  background: #141414;
  border: 1px solid #394a59;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    grid-template-rows: 180px minmax(0, 1fr);
  }
`;

const ListPane = styled.aside`
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #1b1b1b;
  border-right: 1px solid #2e2e2e;
`;

const ListHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid #2e2e2e;
  color: #fff;
  font-weight: 800;
`;

const List = styled.div`
  overflow: auto;
  padding: 8px;
`;

const Row = styled.button<{ $active?: boolean }>`
  display: grid;
  gap: 3px;
  width: 100%;
  margin-bottom: 6px;
  padding: 8px 10px;
  text-align: left;
  color: #fff;
  background: ${({ $active }) => ($active ? "#1d3a52" : "#141414")};
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#333")};
  border-radius: 8px;
  cursor: pointer;
`;

const RowName = styled.span`
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RowPreview = styled.span`
  color: #9ab;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const EditorPane = styled.form`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
`;

const EditorBar = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid #2e2e2e;
  color: #fff;
  font-weight: 800;
`;

const Body = styled.div`
  display: grid;
  gap: 12px;
  padding: 14px;
  overflow: auto;
`;

const Field = styled.label`
  display: grid;
  gap: 6px;
  color: #d7e4ef;
  font-size: 13px;
  font-weight: 700;
`;

const LineInput = styled.input`
  padding: 8px 10px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e0e0e;
  color: #fff;
  font: inherit;
`;

const ContextInput = styled.textarea`
  min-height: 220px;
  padding: 10px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e0e0e;
  color: #fff;
  font: inherit;
  line-height: 1.5;
  resize: vertical;
`;

const Hint = styled.p`
  margin: 0;
  color: #9ab;
  font-size: 13px;
  line-height: 1.45;
`;

const ErrorText = styled.p`
  margin: 0;
  color: #ff8a8a;
  font-size: 13px;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 14px;
  border-top: 1px solid #2e2e2e;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  padding: 8px 12px;
  color: #fff;
  background: ${({ $primary }) => ($primary ? "#1d4f7a" : "#2a2a2a")};
  border: 1px solid ${({ $primary }) => ($primary ? "#1d9bf0" : "#444")};
  border-radius: 8px;
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Empty = styled.p`
  margin: 8px;
  color: #9ab;
  font-size: 13px;
`;

function previewLine(context: string) {
  const line = context.split("\n").find((entry) => entry.trim()) || "Empty context";
  return line;
}

function blankDraft(): EditorShortcut {
  return { id: "", shortcut: "", context: "" };
}

export default function EditorShortcutsButton({
  disabled,
  onApply,
}: {
  disabled?: boolean;
  onApply: (patcher: MarkdownPatcher) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState<EditorShortcut[]>([]);
  const [draft, setDraft] = useState<EditorShortcut>(blankDraft);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const stored = readEditorShortcuts();
    setShortcuts(stored);
    setDraft(stored[0] ? { ...stored[0] } : blankDraft());
    setError("");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const persist = (next: EditorShortcut[]) => {
    setShortcuts(next);
    writeEditorShortcuts(next);
  };

  const save = () => {
    const shortcut = draft.shortcut.replace(/[\r\n]+/g, " ").trim();
    const context = draft.context.replace(/\r\n/g, "\n");
    if (!shortcut) {
      setError(t("shortcuts.oneLine"));
      return;
    }
    if (!context.trim()) {
      setError(t("shortcuts.needContext"));
      return;
    }
    const duplicate = shortcuts.find(
      (item) => item.shortcut === shortcut && item.id !== draft.id
    );
    if (duplicate) {
      setError(t("shortcuts.duplicate"));
      return;
    }
    const saved = { id: draft.id || newEditorShortcutId(), shortcut, context };
    const next = draft.id
      ? shortcuts.map((item) => (item.id === saved.id ? saved : item))
      : [saved, ...shortcuts];
    persist(next);
    setDraft(saved);
    setError("");
  };

  const remove = () => {
    if (!draft.id) {
      setDraft(blankDraft());
      return;
    }
    const next = shortcuts.filter((item) => item.id !== draft.id);
    persist(next);
    setDraft(next[0] ? { ...next[0] } : blankDraft());
    setError("");
  };

  const insert = () => {
    const context = draft.context.replace(/\r\n/g, "\n");
    if (!context) return;
    onApply((value, from, to) => ({
      text: value.slice(0, from) + context + value.slice(to),
      start: from + context.length,
      end: from + context.length,
    }));
    setOpen(false);
  };

  return (
    <>
      <Trigger
        type="button"
        $active={open}
        disabled={disabled}
        title={t("shortcuts.triggerTitle")}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(true)}
      >
        {t("shortcuts.button")}
      </Trigger>
      {open
        ? createPortal(
            <Backdrop onMouseDown={() => setOpen(false)}>
              <Dialog
                role="dialog"
                aria-label={t("shortcuts.title")}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <ListPane>
                  <ListHead>
                    {t("shortcuts.title")}
                    <ActionButton
                      type="button"
                      onClick={() => {
                        setDraft(blankDraft());
                        setError("");
                      }}
                    >
                      {t("shortcuts.new")}
                    </ActionButton>
                  </ListHead>
                  <List>
                    {shortcuts.length === 0 && (
                      <Empty>{t("shortcuts.empty")}</Empty>
                    )}
                    {shortcuts.map((item) => (
                      <Row
                        key={item.id}
                        type="button"
                        $active={item.id === draft.id}
                        onClick={() => {
                          setDraft({ ...item });
                          setError("");
                        }}
                      >
                        <RowName>{item.shortcut}</RowName>
                        <RowPreview>{previewLine(item.context)}</RowPreview>
                      </Row>
                    ))}
                  </List>
                </ListPane>
                <EditorPane
                  onSubmit={(event) => {
                    event.preventDefault();
                    save();
                  }}
                >
                  <EditorBar>
                    {draft.id ? t("shortcuts.edit") : t("shortcuts.newTitle")}
                    <ActionButton type="button" onClick={() => setOpen(false)}>
                      {t("shortcuts.close")}
                    </ActionButton>
                  </EditorBar>
                  <Body>
                    <Hint>{t("shortcuts.hint")}</Hint>
                    <Field>
                      {t("shortcuts.shortcut")}
                      <LineInput
                        value={draft.shortcut}
                        maxLength={80}
                        placeholder="sig"
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            shortcut: event.target.value.replace(/[\r\n]+/g, ""),
                          }))
                        }
                      />
                    </Field>
                    <Field>
                      {t("shortcuts.context")}
                      <ContextInput
                        value={draft.context}
                        placeholder={"Line one\nLine two"}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, context: event.target.value }))
                        }
                      />
                    </Field>
                    {error ? <ErrorText>{error}</ErrorText> : null}
                  </Body>
                  <Actions>
                    <ActionButton type="submit" $primary>
                      {t("shortcuts.save")}
                    </ActionButton>
                    <ActionButton type="button" disabled={!draft.context.trim()} onClick={insert}>
                      {t("shortcuts.insert")}
                    </ActionButton>
                    <ActionButton type="button" onClick={remove}>
                      {t("shortcuts.delete")}
                    </ActionButton>
                  </Actions>
                </EditorPane>
              </Dialog>
            </Backdrop>,
            document.body
          )
        : null}
    </>
  );
}
