import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { useLanguage } from "../language";
import {
  emptyDeletedWork,
  listDeletedWork,
  permanentlyDeleteWork,
  restoreDeletedWork,
  type DeletedNotebookPayload,
  type DeletedWork,
} from "../game/deleted-work";
import { PORTFOLIO_LABELS } from "./portfolio-body";

const Fab = styled.button`
  position: fixed;
  right: 96px;
  bottom: 20px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid #3a4a59;
  border-radius: 999px;
  background: #1b242d;
  color: #e8edf2;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);

  &:hover {
    background: #243140;
  }
`;

const Panel = styled.div`
  position: fixed;
  right: 96px;
  bottom: 76px;
  z-index: 41;
  width: min(420px, calc(100vw - 128px));
  max-height: min(70vh, 560px);
  display: flex;
  flex-direction: column;
  background: #151b22;
  border: 1px solid #3a4a59;
  border-radius: 12px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  overflow: hidden;
`;

const PanelHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid #2a3846;
  color: #fff;
  font-weight: 700;
`;

const HeadActions = styled.div`
  display: flex;
  gap: 6px;
`;

const SmallButton = styled.button<{ $danger?: boolean }>`
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: ${({ $danger }) => ($danger ? "#7a2a2a" : "#2a3846")};
  color: #fff;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  overflow: auto;
`;

const Row = styled.li`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid #243140;
`;

const RowTitle = styled.div`
  color: #e8edf2;
  font-weight: 700;
  line-height: 1.35;
`;

const RowMeta = styled.div`
  color: #8ea0b3;
  font-size: 12px;
`;

const RowActions = styled.div`
  display: flex;
  gap: 6px;
`;

export default function RestoreDeletedWork({
  uid,
  onRestored,
}: {
  uid: string;
  onRestored: (notebookId: string, data: DeletedNotebookPayload) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<DeletedWork[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const listed = await listDeletedWork(uid);
    setItems(listed);
  }, [uid]);

  useEffect(() => {
    if (open) void reload();
  }, [open, reload]);

  const labelFor = (item: DeletedWork) => {
    const title = item.title.trim() || t("trash.untitled");
    if (item.kind === "notebook-page") {
      return t("trash.notebookPage", { title, n: item.pageNumber ?? 1 });
    }
    return `${PORTFOLIO_LABELS[item.kind]} · ${title}`;
  };

  const handleRestore = async (item: DeletedWork) => {
    setBusy(true);
    try {
      const restored = await restoreDeletedWork(uid, item);
      await reload();
      onRestored(restored.notebookId, restored.data);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: DeletedWork) => {
    if (!window.confirm(t("trash.deleteConfirm"))) return;
    setBusy(true);
    try {
      await permanentlyDeleteWork(uid, item.id);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const handleEmpty = async () => {
    if (!window.confirm(t("trash.emptyConfirm"))) return;
    setBusy(true);
    try {
      await emptyDeletedWork(uid);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Fab type="button" onClick={() => setOpen((value) => !value)}>
        <span aria-hidden>🗑️</span>
        {t("trash.restoreDeletedWork")}
      </Fab>
      {open ? (
        <Panel>
          <PanelHead>
            <span>{t("trash.restoreDeletedWork")}</span>
            <HeadActions>
              <SmallButton type="button" $danger disabled={busy || items.length === 0} onClick={() => void handleEmpty()}>
                {t("trash.emptyTrash")}
              </SmallButton>
              <SmallButton type="button" onClick={() => setOpen(false)}>
                ×
              </SmallButton>
            </HeadActions>
          </PanelHead>
          <List>
            {items.length === 0 ? (
              <Row>
                <RowTitle>{t("trash.empty")}</RowTitle>
              </Row>
            ) : (
              items.map((item) => (
                <Row key={item.id}>
                  <RowTitle>{labelFor(item)}</RowTitle>
                  <RowMeta>{new Date(item.deletedAt).toLocaleString()}</RowMeta>
                  <RowActions>
                    <SmallButton type="button" disabled={busy} onClick={() => void handleRestore(item)}>
                      {t("trash.restore")}
                    </SmallButton>
                    <SmallButton type="button" $danger disabled={busy} onClick={() => void handleDelete(item)}>
                      {t("trash.deleteForever")}
                    </SmallButton>
                  </RowActions>
                </Row>
              ))
            )}
          </List>
        </Panel>
      ) : null}
    </>
  );
}
