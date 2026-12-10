import { Link } from "react-router-dom";
import styled from "styled-components";
import { useLanguage, type LanguageCode, type TranslationKey } from "../language";
import gadtacLogo from "./gadtac.png";

const Footer = styled.footer`
  position: relative;
  z-index: 20;
  isolation: isolate;
  width: 100%;
  padding: 16px max(24px, calc((100% - 1200px) / 2)) 20px;
  color: #c6d0dc;
  background:
    radial-gradient(ellipse at 15% 0%, rgba(35, 104, 139, 0.18), transparent 42%),
    #08101b;
  border-top: 1px solid #263645;
  box-sizing: border-box;
  pointer-events: auto;
`;

const FooterContent = styled.div`
  display: grid;
  grid-template-columns: minmax(240px, 1.5fr) repeat(3, minmax(130px, 1fr));
  gap: 36px;
  max-width: 1200px;
  margin: 0 auto;

  @media (max-width: 850px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
    gap: 28px;
  }
`;

const BrandBlock = styled.div`
  max-width: 330px;
`;

const BrandLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: #fff;
  text-decoration: none;
`;

const Logo = styled.img`
  display: block;
  width: auto;
  height: 42px;
  max-width: 110px;
  object-fit: contain;
`;

const BrandName = styled.span`
  font-size: 19px;
  font-weight: 750;
  letter-spacing: 0.04em;
`;

const BrandDescription = styled.p`
  margin: 14px 0 0;
  color: #9eacba;
  font-size: 14px;
  line-height: 1.65;
`;

const LinkColumn = styled.nav`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
`;

const ColumnTitle = styled.h2`
  margin: 2px 0 5px;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const FooterLink = styled(Link)`
  position: relative;
  z-index: 1;
  color: #aebdcb;
  font-size: 14px;
  text-decoration: none;
  cursor: pointer;
  pointer-events: auto;
  transition: color 0.15s ease;

  &:hover {
    color: #fff;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const FooterBottom = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 1200px;
  margin: 24px auto 0;
  padding-top: 18px;
  color: #8493a2;
  border-top: 1px solid #24313d;
  font-size: 13px;
  line-height: 1.5;

  @media (max-width: 520px) {
    align-items: flex-start;
    flex-direction: column;
  }
`;

const LanguageControl = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #aebdcb;
`;

const LanguageSelect = styled.select`
  position: relative;
  z-index: 1;
  min-height: 34px;
  padding: 5px 28px 5px 9px;
  color: #e7edf3;
  background: #111b26;
  border: 1px solid #40505f;
  border-radius: 6px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  pointer-events: auto;
`;

const languageOptions: { value: LanguageCode; label: TranslationKey }[] = [
  { value: "en", label: "language.en" },
  { value: "zh-CN", label: "language.zh-CN" },
  { value: "zh-TW", label: "language.zh-TW" },
  { value: "ko", label: "language.ko" },
  { value: "ko-HJ", label: "language.ko-HJ" },
  { value: "ja", label: "language.ja" },
];

export default function SiteFooter() {
  const { language, setLanguage, t } = useLanguage();
  if (window.self !== window.top) return null;

  return (
    <Footer>
      <FooterContent>
        <BrandBlock>
          <BrandLink to="/" aria-label="GADTAC home">
            <Logo src={gadtacLogo} alt="" />
            <BrandName>GADTAC</BrandName>
          </BrandLink>
          <BrandDescription>
            {t("brand.description")}
          </BrandDescription>
        </BrandBlock>

        <LinkColumn aria-label={t("footer.learning")}>
          <ColumnTitle>{t("footer.learning")}</ColumnTitle>
          <FooterLink to="/playground">{t("footer.problems")}</FooterLink>
          <FooterLink to="/problem-sets">{t("footer.problemSets")}</FooterLink>
          <FooterLink to="/courses">{t("footer.courses")}</FooterLink>
          <FooterLink to="/contests">{t("footer.contests")}</FooterLink>
        </LinkColumn>

        <LinkColumn aria-label={t("footer.community")}>
          <ColumnTitle>{t("footer.community")}</ColumnTitle>
          <FooterLink to="/gammas">{t("footer.gammas")}</FooterLink>
          <FooterLink to="/gadtac-global">{t("footer.gadtacGlobal")}</FooterLink>
          <FooterLink to="/bonfire">{t("footer.bonfire")}</FooterLink>
          <FooterLink to="/papers">{t("footer.papers")}</FooterLink>
        </LinkColumn>

        <LinkColumn aria-label={t("footer.tools")}>
          <ColumnTitle>{t("footer.tools")}</ColumnTitle>
          <FooterLink to="/notes">{t("footer.notes")}</FooterLink>
          <FooterLink to="/assistant">{t("footer.assistant")}</FooterLink>
          <FooterLink to="/create-problem">{t("footer.createGadtac")}</FooterLink>
          <FooterLink to="/profile">{t("footer.profile")}</FooterLink>
          <FooterLink to="/privacy-policy" style={{ fontWeight: 700, textDecoration: "underline" }}>
            {t("legal.privacyPolicy")}
          </FooterLink>
        </LinkColumn>
      </FooterContent>
      <FooterBottom>
        <span>© 2026 Imagment Studios. All rights reserved.</span>
        <span>{t("brand.tagline")}</span>
        <LanguageControl>
          {t("language.label")}
          <LanguageSelect
            aria-label={t("language.label")}
            value={language}
            onChange={(event) => {
              const nextLanguage = event.target.value as LanguageCode;
              if (languageOptions.some((option) => option.value === nextLanguage)) {
                setLanguage(nextLanguage);
              }
            }}
          >
            {languageOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.label)}
              </option>
            ))}
          </LanguageSelect>
        </LanguageControl>
      </FooterBottom>
    </Footer>
  );
}
