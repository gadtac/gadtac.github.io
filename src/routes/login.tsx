import React, { useState, useEffect } from "react";
import { auth } from "../firebase";
import { useLanguage, usesKoreanLegalNotice } from "../language";
import { Link, useNavigate } from "react-router-dom";
import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword } from "firebase/auth";
import {
  Error,
  Form,
  Input,
  Switcher,
  Wrapper,
} from "../components/auth-components";
import GithubButton from "../components/github-btn";
import "./TypewriterAnimation.css";
import "./ResponsiveStyles.css";  // Import responsive styles
import styled from "styled-components";

const GithubLegalFields = styled.div`
  display: grid;
  gap: 8px;
  width: 100%;
  max-width: 420px;
  margin-top: 22px;
  padding: 12px;
  color: #dce5ee;
  background: #111b26;
  border: 1px solid #40505f;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;

  a {
    color: #9dc5e8;
  }
`;

const GithubLegalCheck = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 8px;
`;

const studies = [
  { name: "Geometry", color: "#ff0060" },
  { name: "Algebra", color: "#007bff" },
  { name: "Discrete Mathematics", color: "#28a745" },
  { name: "Topology", color: "#6f42c1" },
  { name: "Analysis", color: "#fd7e14" },
  { name: "Calculus", color: "#fdfd24" },
];

export default function CreateAccount() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const showKoreanLegalNotice = usesKoreanLegalNotice(language);
  const [isLoading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [currentStudy, setCurrentStudy] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(true);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  useEffect(() => {
    const text = studies[currentStudy].name;
    let charIndex = displayedText.length;
    let timer: ReturnType<typeof setInterval>;

    if (isTyping) {
      // Typing animation
      timer = setInterval(() => {
        if (charIndex < text.length) {
          setDisplayedText(text.slice(0, charIndex + 1));
          charIndex++;
        } else {
          clearInterval(timer);
          setTimeout(() => setIsTyping(false), 1000); // Pause before erasing
        }
      }, 100);
    } else {
      // Erasing animation
      timer = setInterval(() => {
        if (charIndex > 0) {
          setDisplayedText(text.slice(0, charIndex - 1));
          charIndex--;
        } else {
          clearInterval(timer);
          setTimeout(() => {
            setIsTyping(true);
            setCurrentStudy((prev) => (prev + 1) % studies.length); // Move to the next study
          }, 1000); // Pause before typing the next study
        }
      }, 100);
    }

    return () => clearInterval(timer);
  }, [isTyping, currentStudy, displayedText]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    name === "email" ? setEmail(value) : setPassword(value);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (isLoading || !email.trim() || !password.trim()) {
      setError(t("auth.fillFields"));
      return;
    }

    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, email, password);
      navigate("/");
    } catch (err) {
      if (err instanceof FirebaseError) {
        switch (err.code) {
          case "auth/user-not-found":
            setError(t("auth.noAccountFound"));
            break;
          case "auth/wrong-password":
            setError(t("auth.wrongPassword"));
            break;
          case "auth/too-many-requests":
            setError(t("auth.tooManyAttempts"));
            break;
          default:
            setError(t("auth.unexpected"));
        }
      } else {
        setError(t("auth.connectionError"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Wrapper>
      {/* Animated Title */}
      <div className="typewriter-container">
        <h1 className="typewriter">
          {t("auth.intro")}{" "}
          <span style={{ color: studies[currentStudy].color, fontWeight: 'bold' }}>
            {displayedText}
          </span>
        </h1>
      </div>

      {/* Login Form */}
      <Form onSubmit={handleSubmit}>
        <Input
          onChange={handleChange}
          name="email"
          value={email}
          placeholder={t("auth.email")}
          type="email"
          required
          aria-label={t("auth.emailAddress")}
          disabled={isLoading}
        />
        <Input
          onChange={handleChange}
          name="password"
          value={password}
          placeholder={t("auth.password")}
          type="password"
          required
          aria-label={t("auth.password")}
          disabled={isLoading}
        />
        <Input
          type="submit"
          value={isLoading ? t("common.loading") : t("auth.login")}
          disabled={isLoading}
        />
      </Form>
      {error && <Error role="alert">{error}</Error>}
      <Switcher>
        {t("auth.noAccount")}{" "}
        <Link to="/create-account">{t("auth.createOne")}</Link>
      </Switcher>
      {showKoreanLegalNotice && (
        <GithubLegalFields>
          <span>
            {t("legal.readPolicy")}{" "}
            <Link to="/privacy-policy">{t("legal.privacyPolicy")}</Link>
          </span>
          <GithubLegalCheck>
            <input
              type="checkbox"
              checked={privacyAcknowledged}
              onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
            />
            {t("legal.privacyAcknowledgement")}
          </GithubLegalCheck>
          <GithubLegalCheck>
            <input
              type="checkbox"
              checked={ageConfirmed}
              onChange={(event) => setAgeConfirmed(event.target.checked)}
            />
            {t("legal.ageConfirmation")}
          </GithubLegalCheck>
        </GithubLegalFields>
      )}
      <GithubButton
        disabled={showKoreanLegalNotice && (!privacyAcknowledged || !ageConfirmed)}
      />
    </Wrapper>
  );
}