import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  updateProfile,
} from "firebase/auth";
import { collection, doc, serverTimestamp, query, where, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase.ts";
import { useLanguage } from "../language";
import { usesKoreanLegalNotice } from "../language-legal";
import {
  Form,
  Error,
  Input,
  Switcher,
  Title,
  Wrapper,
} from "../components/auth-components.ts";
import GithubButton from "../components/github-btn.tsx";
import { AffiliationFields } from "../components/affiliation-fields";
import { LegalConsentFields } from "../components/legal-consent-fields";
import { normalizeAffiliationList } from "../game/profile-info";
import styled from "styled-components";

const CheckRow = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  color: white;
  font-size: 14px;
  margin: 4px 0;
`;

const ExtraFields = styled.div`
  display: grid;
  gap: 12px;
  color: white;
`;

export default function CreateAccount() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const showKoreanLegalNotice = usesKoreanLegalNotice(language);
  const [isLoading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [schools, setSchools] = useState<string[]>([]);
  const [workplaces, setWorkplaces] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  // Handle input changes
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === "email") setEmail(value);
    else if (name === "password") setPassword(value);
    else if (name === "confirmPassword") setConfirmPassword(value);
    else if (name === "nickname") setNickname(value);
  };

  // Validate nickname
  const isValidNickname = (nickname: string) => {
    return /^[a-zA-Z_]{4,15}$/.test(nickname);
  };

  // Handle form submission
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
  
    if (isLoading || email === "" || password === "" || confirmPassword === "" || nickname === "") return;

    if (showKoreanLegalNotice && (!privacyAcknowledged || !ageConfirmed)) {
      setError(t("legal.signupRequired"));
      return;
    }
  
    // Check if passwords match
    if (password !== confirmPassword) {
      setError(t("auth.passwordMismatch"));
      return;
    }
  
    // Check if password length is at least 6 characters
    if (password.length < 6) {
      setError(t("auth.passwordLength"));
      return;
    }
  
    // Validate nickname
    if (!isValidNickname(nickname)) {
      setError(t("auth.nicknameFormat"));
      return;
    }
  
    try {
      setLoading(true);

      const credentials = await createUserWithEmailAndPassword(auth, email, password);
      try {
        const nicknameSnapshot = await getDocs(
          query(collection(db, "users"), where("nickname", "==", nickname))
        );
        if (!nicknameSnapshot.empty) {
          await deleteUser(credentials.user);
          setError(t("auth.nicknameTaken"));
          return;
        }
      } catch (nicknameError) {
        await deleteUser(credentials.user).catch(() => undefined);
        throw nicknameError;
      }

      await setDoc(doc(db, "users", credentials.user.uid), {
        email: email.trim().toLowerCase(),
        id: credentials.user.uid,
        nickname,
        showEmail,
        language,
        schools: normalizeAffiliationList(schools),
        workplaces: normalizeAffiliationList(workplaces),
        coins: 0,
        hearts: 5,
        rating: 0,
        badges: [],
        contributionCount: 0,
        createdProblemCount: 0,
        streak: 0,
        streakAnchor: null,
        frozenDates: [],
        inventory: {
          apple: 0,
          goldenApple: 0,
          streakFreeze: 0,
          glucose100: 0,
          glucose50: 0,
          glucose25: 0,
          water: 0,
        },
        glucoseEffect: null,
        solveMap: {},
        friends: [],
        blocked: [],
        sentFriendRequests: [],
        acceptedFriendRequests: [],
        notifications: [],
        timestamp: serverTimestamp(),
      });

      try {
        const allUsersSnapshot = await getDocs(collection(db, "users"));
        const updatePromises = allUsersSnapshot.docs.map((userDoc) => {
          const userData = userDoc.data();
          const updates: any = {};

          if (userData.notifications == null) {
            updates.notifications = [];
          }
          if (userData.friends == null) {
            updates.friends = [];
          }
          if (userData.blocked == null) {
            updates.blocked = [];
          }
          if (userData.sentFriendRequests == null) {
            updates.sentFriendRequests = [];
          }
          if (userData.acceptedFriendRequests == null) {
            updates.acceptedFriendRequests = [];
          }

          if (Object.keys(updates).length > 0) {
            return updateDoc(userDoc.ref, updates);
          }

          return Promise.resolve();
        });
        await Promise.all(updatePromises);
      } catch (updateError) {
        console.error("Error ensuring user friend request fields for all users:", updateError);
      }
  
      await updateProfile(credentials.user, { displayName: nickname });
      navigate("/login");
    } catch (e) {
      console.error("Error creating account:", e);
      const code = e && typeof e === "object" && "code" in e ? String(e.code) : "";
      if (code === "auth/email-already-in-use") setError(t("auth.emailTaken"));
      else if (code === "auth/invalid-email") setError(t("auth.invalidEmail"));
      else if (code === "auth/weak-password") setError(t("auth.passwordLength"));
      else if (
        code === "auth/web-storage-unsupported" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        setError(t("auth.browserStorage"));
      } else setError(t("auth.createError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Wrapper>
      <Title>{t("auth.helloPlayer")}</Title>
      <Form onSubmit={onSubmit}>
        <Input onChange={onChange} name="email" value={email} placeholder={t("auth.email")} type="email" required />
        <Input onChange={onChange} value={password} name="password" placeholder={t("auth.password")} type="password" required />
        <Input onChange={onChange} value={confirmPassword} name="confirmPassword" placeholder={t("auth.confirmPassword")} type="password" required />
        <Input onChange={onChange} value={nickname} name="nickname" placeholder={t("auth.nickname")} type="text" required />
        <CheckRow>
          <input
            type="checkbox"
            checked={showEmail}
            onChange={(event) => setShowEmail(event.target.checked)}
          />
          {t("auth.showEmail")}
        </CheckRow>
        <ExtraFields>
          <AffiliationFields
            stacked
            schools={schools}
            workplaces={workplaces}
            onSchoolsChange={setSchools}
            onWorkplacesChange={setWorkplaces}
          />
        </ExtraFields>
        {showKoreanLegalNotice && (
          <LegalConsentFields
            privacyAcknowledged={privacyAcknowledged}
            ageConfirmed={ageConfirmed}
            onPrivacyChange={setPrivacyAcknowledged}
            onAgeChange={setAgeConfirmed}
          />
        )}
        <Input
          type="submit"
          value={isLoading ? t("common.loading") : t("auth.createAccount")}
          disabled={isLoading || (showKoreanLegalNotice && (!privacyAcknowledged || !ageConfirmed))}
        />
      </Form>
      {error && <Error>{error}</Error>}
      <Switcher>
        {t("auth.hasAccount")} <Link to="/login">{t("auth.loginLink")}</Link>
      </Switcher>
      <GithubButton
        disabled={showKoreanLegalNotice && (!privacyAcknowledged || !ageConfirmed)}
        legalAccepted={!showKoreanLegalNotice || (privacyAcknowledged && ageConfirmed)}
        profile={{ nickname, showEmail, language, schools, workplaces }}
      />
    </Wrapper>
  );
}