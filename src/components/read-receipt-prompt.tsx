import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import { onAuthStateChanged } from "firebase/auth";
import { updateDoc } from "firebase/firestore";
import { auth } from "../firebase";
import { getUserDocument } from "../user-document";
import { useLanguage } from "../language";
import { parseReadReceipts, type ReadReceiptStatus } from "../game/read-receipts";

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(4, 10, 16, 0.72);
`;

const Card = styled.div`
  width: min(420px, 100%);
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 28px 24px 22px;
  border-radius: 22px;
  background: #102018;
  border: 1px solid rgba(212, 180, 90, 0.35);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  text-align: center;
`;

const Art = styled.img`
  width: 112px;
  height: 112px;
  object-fit: contain;
`;

const Prompt = styled.p`
  margin: 0;
  color: #f4efe2;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.45;
`;

const Actions = styled.div`
  display: flex;
  gap: 10px;
  width: 100%;
`;

const Choice = styled.button<{ $primary?: boolean }>`
  flex: 1;
  border: 1px solid ${(props) => (props.$primary ? "#f0d889" : "rgba(255,255,255,0.16)")};
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  color: ${(props) => (props.$primary ? "#0b2418" : "#e8f2ea")};
  background: ${(props) =>
    props.$primary ? "linear-gradient(180deg, #d4b45a 0%, #b8943c 100%)" : "transparent"};

  &:hover {
    filter: brightness(1.08);
  }
`;

export function useReadReceiptPreference() {
  const [status, setStatus] = useState<ReadReceiptStatus>("loading");

  useEffect(() => {
    let cancelled = false;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user?.uid) {
        if (!cancelled) setStatus("unset");
        return;
      }

      getUserDocument(user.uid)
        .then((snapshot) => {
          if (cancelled) return;
          const preference = parseReadReceipts(snapshot?.data()?.readReceipts);
          if (preference === true) setStatus("on");
          else if (preference === false) setStatus("off");
          else setStatus("unset");
        })
        .catch((error) => {
          console.error("Could not load read-receipt preference.", error);
          if (!cancelled) setStatus("unset");
        });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const choose = useCallback(async (enabled: boolean) => {
    setStatus(enabled ? "on" : "off");
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const snapshot = await getUserDocument(uid);
    if (!snapshot) return;
    await updateDoc(snapshot.ref, { readReceipts: enabled });
  }, []);

  return {
    loading: status === "loading",
    promptOpen: status === "unset",
    enabled: status === "on",
    choose,
  };
}

export function ReadReceiptPrompt({
  open,
  onChoose,
}: {
  open: boolean;
  onChoose: (enabled: boolean) => void;
}) {
  const { t } = useLanguage();
  if (!open) return null;

  return (
    <Overlay role="dialog" aria-modal="true" aria-labelledby="read-receipt-prompt">
      <Card>
        <Art src="/image_assets/readMessages.png" alt="" />
        <Prompt id="read-receipt-prompt">{t("readReceipts.prompt")}</Prompt>
        <Actions>
          <Choice type="button" $primary onClick={() => onChoose(true)}>
            {t("readReceipts.yes")}
          </Choice>
          <Choice type="button" onClick={() => onChoose(false)}>
            {t("readReceipts.no")}
          </Choice>
        </Actions>
      </Card>
    </Overlay>
  );
}

export const ReadCount = styled.span`
  flex-shrink: 0;
  min-width: 1em;
  padding-bottom: 2px;
  font-size: 12px;
  font-weight: 800;
  color: #3ddc84;
  line-height: 1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  pointer-events: none;
`;

export function MessageReadCount({
  show,
  count,
  isOwn,
}: {
  show: boolean;
  count: number;
  isOwn: boolean;
}) {
  if (!show) return null;
  if (!isOwn && count <= 0) return null;
  return <ReadCount>{count}</ReadCount>;
}
