import { useState, type FormEvent } from "react";
import { signOut } from "firebase/auth";
import styled from "styled-components";
import { auth } from "../firebase";
import { useLanguage } from "../language";
import {
  clearGithubLegalPending,
  createGithubUserDocument,
} from "../game/github-signup";
import { LegalConsentFields } from "./legal-consent-fields";
import {
  Error,
  Input,
  Title,
  Wrapper,
} from "./auth-components";

const GateForm = styled.form`
  display: grid;
  gap: 16px;
  width: 100%;
  max-width: 420px;
  margin-top: 24px;
  justify-items: center;
`;

const Actions = styled.div`
  display: grid;
  gap: 10px;
  width: 100%;
`;

const Cancel = styled.button`
  background: transparent;
  border: 0;
  color: #9dc5e8;
  cursor: pointer;
  font-size: 14px;
  padding: 8px;
`;

export default function GithubLegalGate({
  onCompleted,
}: {
  onCompleted: () => void;
}) {
  const { language, t } = useLanguage();
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const accepted = privacyAcknowledged && ageConfirmed;

  const finish = async (event: FormEvent) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user || !accepted || saving) {
      setError(t("legal.signupRequired"));
      return;
    }

    try {
      setSaving(true);
      setError("");
      await createGithubUserDocument(user, { language });
      clearGithubLegalPending(user.uid);
      onCompleted();
    } catch (err) {
      console.error(err);
      setError(t("auth.createError"));
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    const uid = auth.currentUser?.uid;
    await signOut(auth);
    if (uid) clearGithubLegalPending(uid);
    onCompleted();
  };

  return (
    <Wrapper>
      <Title>{t("legal.githubFirstTitle")}</Title>
      <GateForm onSubmit={finish}>
        <LegalConsentFields
          privacyAcknowledged={privacyAcknowledged}
          ageConfirmed={ageConfirmed}
          onPrivacyChange={setPrivacyAcknowledged}
          onAgeChange={setAgeConfirmed}
        />
        {error ? <Error role="alert">{error}</Error> : null}
        <Actions>
          <Input
            type="submit"
            value={saving ? t("common.loading") : t("legal.githubFirstContinue")}
            disabled={saving || !accepted}
          />
          <Cancel type="button" onClick={() => void cancel()}>
            {t("legal.githubFirstCancel")}
          </Cancel>
        </Actions>
      </GateForm>
    </Wrapper>
  );
}
