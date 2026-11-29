import { useEffect, useState } from "react";
import { cachedRatingStyle, loadRatingStyle } from "../game/rating-cache";
import { isNamelessScholarName } from "../game/nameless-scholar";
import { useLanguage } from "../language";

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

  return (
    <span style={{ color: nameless ? "#9eacba" : color, fontWeight: 700 }}>
      {nameless ? t("common.namelessScholar") : name}
    </span>
  );
}
