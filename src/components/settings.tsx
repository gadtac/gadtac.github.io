import { useEffect, useState, type FormEvent } from "react";
import styled from "styled-components";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { collection, getDocs, query, updateDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import AccountDeletionDialog from "./account-deletion-dialog";
import { AffiliationFields } from "./affiliation-fields";
import { getUserDocument } from "../user-document";
import { usesPasswordProvider } from "../game/account-deletion";
import { parseReadReceipts } from "../game/read-receipts";
import {
  normalizeAffiliationList,
  showEmailPublicly,
} from "../game/profile-info";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import { useReadingFont } from "../reading-font";

const Wrapper = styled.div`
  min-height: 100vh;
  padding: 96px 24px 32px;
`;

const Page = styled.div`
  width: min(720px, 100%);
  margin: 0 auto;
  display: grid;
  gap: 18px;
`;

const Card = styled.section`
  display: grid;
  gap: 14px;
  padding: 24px;
  background: rgba(12, 18, 40, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 24px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 28px;
  font-weight: 800;
`;

const Heading = styled.h2`
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: #c5d6ea;
`;

const Field = styled.input`
  width: 100%;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #2f4361;
  font-size: 15px;
  color: #f7f9fc;
  background: rgba(255, 255, 255, 0.05);
`;

const FontSelect = styled.select`
  width: 100%;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #2f4361;
  font-size: 15px;
  color: #f7f9fc;
  background: #121b2b;
  font-family: var(--gadtac-reading-font);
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

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Toggle = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  color: #e8eef6;
  font-weight: 700;
  cursor: pointer;
`;

const Button = styled.button<{ $danger?: boolean }>`
  justify-self: start;
  border: ${(props) =>
    props.$danger ? "1px solid rgba(180, 35, 24, 0.55)" : "0"};
  border-radius: 14px;
  padding: 10px 14px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  color: ${(props) => (props.$danger ? "#ff8a8a" : "#0b2418")};
  background: ${(props) =>
    props.$danger
      ? "transparent"
      : "linear-gradient(180deg, #d4b45a 0%, #b8943c 100%)"};

  &:hover {
    filter: brightness(1.06);
    background: ${(props) =>
      props.$danger ? "rgba(180, 35, 24, 0.2)" : undefined};
    color: ${(props) => (props.$danger ? "#fff" : undefined)};
  }
`;

const NICKNAME_PATTERN = /^[a-zA-Z_]{4,15}$/;

export default function Settings() {
  const { t } = useLanguage();
  const { font, setFont, storageError: fontStorageError } = useReadingFont();
  usePageTitle(t("title.settings"));
  const user = auth.currentUser;
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [schools, setSchools] = useState<string[]>([]);
  const [workplaces, setWorkplaces] = useState<string[]>([]);
  const [readReceipts, setReadReceipts] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const canChangePassword = usesPasswordProvider(user);

  useEffect(() => {
    let cancelled = false;
    if (!user?.uid) return;

    getUserDocument(user.uid).then((snapshot) => {
      if (cancelled || !snapshot) return;
      const data = snapshot.data() || {};
      setNickname(typeof data.nickname === "string" ? data.nickname : "");
      setEmail(typeof data.email === "string" ? data.email : user.email || "");
      setShowEmail(showEmailPublicly(data.showEmail));
      setSchools(normalizeAffiliationList(data.schools));
      setWorkplaces(normalizeAffiliationList(data.workplaces));
      setReadReceipts(parseReadReceipts(data.readReceipts) === true);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.uid, user?.email]);

  const savePatch = async (patch: {
    nickname?: string;
    showEmail?: boolean;
    schools?: string[];
    workplaces?: string[];
    readReceipts?: boolean;
  }) => {
    if (!user?.uid) return;
    const snapshot = await getUserDocument(user.uid);
    if (!snapshot) throw new Error("missing user");
    await updateDoc(snapshot.ref, patch);
  };

  const saveNickname = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!NICKNAME_PATTERN.test(nickname)) {
      setError(t("auth.nicknameFormat"));
      return;
    }
    setBusy(true);
    try {
      const taken = await getDocs(
        query(collection(db, "users"), where("nickname", "==", nickname))
      );
      if (taken.docs.some((entry) => entry.id !== user?.uid && entry.data().id !== user?.uid)) {
        setError(t("auth.nicknameTaken"));
        return;
      }
      await savePatch({ nickname });
    } catch (saveError) {
      console.error(saveError);
      setError(t("account.profileLoadError"));
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!user?.email) return;
    if (newPassword.length < 6) {
      setError(t("auth.passwordLength"));
      return;
    }
    setBusy(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      alert(t("settings.passwordSaved"));
    } catch (saveError) {
      console.error(saveError);
      setError(t("settings.passwordFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Wrapper>
        <Page>
          <Title>{t("settings.title")}</Title>

          <Card>
            <Heading>{t("settings.typography")}</Heading>
            <FontSelect
              value={font}
              aria-label={t("settings.readingFont")}
              onChange={(event) => {
                const next = event.target.value;
                if (next === "system" || next === "academic" || next === "classic") {
                  setFont(next);
                }
              }}
            >
              <option value="system">{t("settings.fontSystem")}</option>
              <option value="academic">{t("settings.fontAcademic")}</option>
              <option value="classic">{t("settings.fontClassic")}</option>
            </FontSelect>
            <Help>{t("settings.fontHelp")}</Help>
            {fontStorageError && <ErrorText>{t("settings.fontStorageError")}</ErrorText>}
          </Card>

          <Card>
            <Heading>{t("settings.nickname")}</Heading>
            <form onSubmit={saveNickname}>
              <Field
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                maxLength={15}
              />
              <Row style={{ marginTop: 10 }}>
                <Button type="submit" disabled={busy}>
                  {t("settings.saveNickname")}
                </Button>
              </Row>
            </form>
          </Card>

          <Card>
            <Heading>{t("settings.account")}</Heading>
            <Help>{email}</Help>
            <Toggle>
              <input
                type="checkbox"
                checked={showEmail}
                onChange={(event) => {
                  const next = event.target.checked;
                  setShowEmail(next);
                  savePatch({ showEmail: next }).catch((saveError) =>
                    console.error(saveError)
                  );
                }}
              />
              {t("settings.showEmail")}
            </Toggle>
            <AffiliationFields
              schools={schools}
              workplaces={workplaces}
              stacked
              onSchoolsChange={(next) => {
                setSchools(next);
                savePatch({ schools: next }).catch((saveError) => console.error(saveError));
              }}
              onWorkplacesChange={(next) => {
                setWorkplaces(next);
                savePatch({ workplaces: next }).catch((saveError) => console.error(saveError));
              }}
            />
          </Card>

          <Card>
            <Heading>{t("settings.password")}</Heading>
            {canChangePassword ? (
              <form onSubmit={savePassword}>
                <div style={{ display: "grid", gap: 8 }}>
                  <Field
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder={t("settings.currentPassword")}
                  />
                  <Field
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder={t("settings.newPassword")}
                  />
                </div>
                <Row style={{ marginTop: 10 }}>
                  <Button type="submit" disabled={busy}>
                    {t("settings.savePassword")}
                  </Button>
                </Row>
              </form>
            ) : (
              <Help>{t("settings.githubPassword")}</Help>
            )}
          </Card>

          <Card>
            <Heading>{t("settings.readReceipts")}</Heading>
            <Toggle>
              <input
                type="checkbox"
                checked={readReceipts}
                onChange={(event) => {
                  const next = event.target.checked;
                  setReadReceipts(next);
                  savePatch({ readReceipts: next }).catch((saveError) =>
                    console.error(saveError)
                  );
                }}
              />
              {t("settings.readReceipts")}
            </Toggle>
            <Help>{t("settings.readReceiptsHelp")}</Help>
          </Card>

          <Card>
            <Heading>{t("settings.withdraw")}</Heading>
            <Button type="button" $danger onClick={() => setShowDelete(true)}>
              {t("account.delete")}
            </Button>
          </Card>

          {error ? <ErrorText>{error}</ErrorText> : null}
        </Page>
      </Wrapper>
      {showDelete && (
        <AccountDeletionDialog
          nickname={nickname || user?.uid || "account"}
          onClose={() => setShowDelete(false)}
          onDeleted={() => {
            window.location.href = "/login";
          }}
        />
      )}
    </>
  );
}
