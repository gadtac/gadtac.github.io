import { useState } from "react";
import styled from "styled-components";
import { auth } from "../firebase";
import { useLanguage } from "../language";
import {
  usesPasswordProvider,
  withdrawAccount,
} from "../game/account-deletion";

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(4, 8, 16, 0.72);
`;

const Dialog = styled.div`
  width: min(520px, 100%);
  padding: 24px;
  color: #e8eef5;
  background: #121a26;
  border: 1px solid #3a4d62;
  border-radius: 16px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
`;

const Title = styled.h2`
  margin: 0 0 10px;
  color: #fff;
  font-size: 22px;
`;

const Lead = styled.p`
  margin: 0 0 12px;
  color: #c5d0dc;
  line-height: 1.6;
`;

const List = styled.ul`
  margin: 0 0 18px;
  padding-left: 20px;
  color: #d5dee8;
  line-height: 1.6;
`;

const Field = styled.label`
  display: grid;
  gap: 6px;
  margin-bottom: 12px;
  color: #c5d0dc;
  font-size: 13px;
  font-weight: 700;
`;

const Input = styled.input`
  padding: 11px 12px;
  color: #f7f9fc;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid #2f4361;
  border-radius: 10px;
  font: inherit;
  font-size: 15px;
  font-weight: 500;
`;

const ErrorText = styled.p`
  margin: 0 0 12px;
  color: #ff8a8a;
  font-size: 14px;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
`;

const CancelButton = styled.button`
  padding: 10px 14px;
  color: #d5dee8;
  background: transparent;
  border: 1px solid #40505f;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
`;

const DeleteButton = styled.button`
  padding: 10px 14px;
  color: #fff;
  background: #b42318;
  border: 0;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

export default function AccountDeletionDialog({
  nickname,
  onClose,
  onDeleted,
}: {
  nickname: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useLanguage();
  const user = auth.currentUser;
  const needsPassword = usesPasswordProvider(user);
  const [typedNickname, setTypedNickname] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const confirmed = typedNickname.trim() === nickname.trim();

  const submit = async () => {
    if (!confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      await withdrawAccount(password);
      onDeleted();
    } catch (submitError) {
      console.error(submitError);
      setError(t("account.deleteError"));
      setBusy(false);
    }
  };

  return (
    <Overlay>
      <Dialog role="dialog" aria-modal="true" aria-labelledby="account-delete-title">
        <Title id="account-delete-title">{t("account.deleteTitle")}</Title>
        <Lead>{t("account.deleteLead")}</Lead>
        <List>
          <li>{t("account.deleteErase")}</li>
          <li>{t("account.deleteKeep")}</li>
        </List>
        <Field>
          {t("account.deleteTypeNickname")}
          <Input
            value={typedNickname}
            onChange={(event) => setTypedNickname(event.target.value)}
            autoComplete="off"
          />
        </Field>
        {needsPassword ? (
          <Field>
            {t("account.deletePassword")}
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Field>
        ) : (
          <Lead>{t("account.deleteGithub")}</Lead>
        )}
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Actions>
          <CancelButton type="button" onClick={onClose} disabled={busy}>
            {t("account.deleteCancel")}
          </CancelButton>
          <DeleteButton type="button" onClick={submit} disabled={!confirmed || busy}>
            {busy ? t("account.deleteBusy") : t("account.deleteSubmit")}
          </DeleteButton>
        </Actions>
      </Dialog>
    </Overlay>
  );
}
