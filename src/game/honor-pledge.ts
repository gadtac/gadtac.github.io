import type { LanguageCode } from "../language";

export const HONOR_PLEDGE: Record<LanguageCode, string> = {
  en: "I pledge to compete honestly, without shame before heaven",
  "zh-CN": "君子慎独，不欺暗室",
  "zh-TW": "君子慎獨，不欺暗室",
  ko: "죽는 날까지 하늘을 우러러 한 점 부끄럼이 없기를",
  "ko-HJ": "죽는 날까지 하늘을 우러러 한 점 부끄럼이 없기를",
  ja: "正々堂々、天に恥じぬ勝負を誓います",
};

export function honorPledgeMatches(language: LanguageCode, value: string) {
  return value.trim() === HONOR_PLEDGE[language];
}
