import { Link } from "react-router-dom";
import styled from "styled-components";
import { useLanguage } from "../language";

const Box = styled.div`
  display: grid;
  gap: 8px;
  width: 100%;
  max-width: 420px;
  padding: 12px;
  color: #dce5ee;
  background: #111b26;
  border: 1px solid #40505f;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  box-sizing: border-box;

  p {
    margin: 0;
  }

  a {
    color: #9dc5e8;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const CheckRow = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: inherit;
  font-size: 13px;
`;

export function LegalConsentFields({
  privacyAcknowledged,
  ageConfirmed,
  onPrivacyChange,
  onAgeChange,
}: {
  privacyAcknowledged: boolean;
  ageConfirmed: boolean;
  onPrivacyChange: (checked: boolean) => void;
  onAgeChange: (checked: boolean) => void;
}) {
  const { t } = useLanguage();

  return (
    <Box>
      <p>
        {t("legal.readPolicy")}{" "}
        <Link to="/privacy-policy">{t("legal.privacyPolicy")}</Link>
      </p>
      <CheckRow>
        <input
          type="checkbox"
          checked={privacyAcknowledged}
          onChange={(event) => onPrivacyChange(event.target.checked)}
        />
        {t("legal.privacyAcknowledgement")}
      </CheckRow>
      <CheckRow>
        <input
          type="checkbox"
          checked={ageConfirmed}
          onChange={(event) => onAgeChange(event.target.checked)}
        />
        {t("legal.ageConfirmation")}
      </CheckRow>
    </Box>
  );
}
