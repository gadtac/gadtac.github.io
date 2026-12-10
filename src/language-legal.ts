import type { LanguageCode } from "./language";

export function usesKoreanLegalNotice(language: LanguageCode): boolean {
  const browserLanguages = navigator.languages?.length
    ? navigator.languages
    : [navigator.language];
  const hasKoreanBrowserLanguage = browserLanguages.some((locale) =>
    locale.toLowerCase().startsWith("ko")
  );
  return (
    language === "ko" ||
    language === "ko-HJ" ||
    hasKoreanBrowserLanguage ||
    Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Seoul"
  );
}
