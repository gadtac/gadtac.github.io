import {
  GithubAuthProvider,
  getAdditionalUserInfo,
  signInWithPopup,
} from "firebase/auth";
import { styled } from "styled-components";
import { auth } from "../firebase";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../language";
import { usesKoreanLegalNotice } from "../language-legal";
import {
  clearGithubLegalPending,
  createGithubUserDocument,
  setGithubLegalPending,
  type GithubSignupProfile,
} from "../game/github-signup";

const Button = styled.button`
  margin-top: 50px;
  background-color: white;
  font-weight: 500;
  width: 100%;
  max-width: 420px;
  color: black;
  padding: 10px 20px;
  border-radius: 50px;
  border: 0;
  display: flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;
const Logo = styled.img`
  height: 25px;
`;

export default function GithubButton({
  disabled = false,
  legalAccepted = false,
  profile,
}: {
  disabled?: boolean;
  legalAccepted?: boolean;
  profile?: GithubSignupProfile;
}) {
  const navigate = useNavigate();
  const { language } = useLanguage();

  const onClick = async () => {
    try {
      const provider = new GithubAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const info = getAdditionalUserInfo(result);
      const firstAppearance = Boolean(info?.isNewUser);

      if (firstAppearance && usesKoreanLegalNotice(language) && !legalAccepted) {
        setGithubLegalPending(result.user.uid);
        navigate("/");
        return;
      }

      if (firstAppearance) {
        await createGithubUserDocument(
          result.user,
          { language, ...profile },
          info?.username ?? result.user.displayName ?? ""
        );
        clearGithubLegalPending(result.user.uid);
      }

      navigate("/");
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <Button type="button" disabled={disabled} onClick={onClick}>
      <Logo src="/github-logo.svg" />
      Continue with Github
    </Button>
  );
}
