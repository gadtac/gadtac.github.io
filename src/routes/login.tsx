import React, { useState, useEffect } from "react";
import { auth } from "../firebase";
import { useLanguage } from "../language";
import { Link, useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { firebaseErrorCode, firebaseErrorMessage } from "../game/firebase-error";
import {
  Error,
  Form,
  Input,
  Switcher,
  Title,
  Wrapper,
} from "../components/auth-components";
import GithubButton from "../components/github-btn";
import "./TypewriterAnimation.css";
import "./ResponsiveStyles.css";  // Import responsive styles

const studies = [
  { name: "Geometry", color: "#ff0060" },
  { name: "Algebra", color: "#007bff" },
  { name: "Discrete Mathematics", color: "#28a745" },
  { name: "Topology", color: "#6f42c1" },
  { name: "Analysis", color: "#fd7e14" },
  { name: "Calculus", color: "#fdfd24" },
];

export default function CreateAccount() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [isLoading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [currentStudy, setCurrentStudy] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(true);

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

    const trimmedEmail = email.trim();
    if (isLoading || !trimmedEmail || !password.trim()) {
      setError(t("auth.fillFields"));
      return;
    }

    try {
      setLoading(true);
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
      navigate("/");
    } catch (err) {
      console.error("Login failed:", err);
      const code = firebaseErrorCode(err);
      switch (code) {
        case "auth/user-not-found":
          setError(t("auth.noAccountFound"));
          break;
        case "auth/wrong-password":
        case "auth/invalid-credential":
        case "auth/invalid-login-credentials":
          setError(t("auth.invalidCredential"));
          break;
        case "auth/invalid-email":
          setError(t("auth.invalidEmail"));
          break;
        case "auth/user-disabled":
          setError(t("auth.userDisabled"));
          break;
        case "auth/too-many-requests":
          setError(t("auth.tooManyAttempts"));
          break;
        case "auth/network-request-failed":
          setError(t("auth.connectionError"));
          break;
        case "auth/unauthorized-domain":
        case "auth/operation-not-allowed":
        case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
          setError(`${t("auth.unexpected")} (${code})`);
          break;
        default:
          setError(
            `${t("auth.unexpected")}${code ? ` (${code})` : firebaseErrorMessage(err) ? ` (${firebaseErrorMessage(err)})` : ""}`
          );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Wrapper>
      <Title style={{ margin: "0 0 48px" }}>{t("auth.login")}</Title>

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
      <GithubButton />
    </Wrapper>
  );
}