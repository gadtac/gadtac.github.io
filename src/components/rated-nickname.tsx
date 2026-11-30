import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { cachedRatingStyle, loadRatingStyle } from "../game/rating-cache";
import { isNamelessScholarName } from "../game/nameless-scholar";
import { useLanguage } from "../language";

const NicknameLink = styled(Link)<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-weight: 700;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
`;

export function RatedNickname({
  uid,
  name,
}: {
  uid?: string;
  name: string;
}) {
  const { t } = useLanguage();
  const nameless = isNamelessScholarName(name);
  const [color, setColor] = useState(
    () => (nameless ? "#9eacba" : (uid && cachedRatingStyle(uid)?.color) || "#ffffff")
  );

  useEffect(() => {
    if (!uid || nameless) {
      setColor("#9eacba");
      return;
    }
    let alive = true;
    loadRatingStyle(uid).then((style) => {
      if (alive) setColor(style.color);
    });
    return () => {
      alive = false;
    };
  }, [uid, nameless]);

  const label = nameless ? t("common.namelessScholar") : name;
  const displayColor = nameless ? "#9eacba" : color;
  return uid ? (
    <NicknameLink to={`/profile/${encodeURIComponent(uid)}`} $color={displayColor}>
      {label}
    </NicknameLink>
  ) : (
    <span style={{ color: displayColor, fontWeight: 700 }}>{label}</span>
  );
}
