import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import styled from "styled-components";
import { auth } from "../firebase";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import { getUserDocument } from "../user-document";
import { BADGE_CATALOG, commentCountFrom, earnedBadgeIds } from "../game/rating";
import SideMenu from "./sidemenu";

const Page = styled.main`
  width: min(1100px, calc(100% - 32px));
  margin: 96px auto 40px;
  color: #fff;
`;

const Header = styled.header`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  align-items: end;
  margin-bottom: 22px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 32px;
`;

const Back = styled(Link)`
  color: #9dc5e8;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const Section = styled.section`
  margin-bottom: 22px;
`;

const SectionTitle = styled.h2`
  margin: 0 0 12px;
  color: #e0f1ff;
  font-size: 20px;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
`;

const Card = styled.article<{ $earned: boolean }>`
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid ${({ $earned }) => ($earned ? "rgba(255, 215, 0, 0.45)" : "rgba(255,255,255,0.08)")};
  background: ${({ $earned }) =>
    $earned ? "rgba(255, 215, 0, 0.12)" : "rgba(255,255,255,0.03)"};
  opacity: ${({ $earned }) => ($earned ? 1 : 0.55)};
`;

const Name = styled.h3`
  margin: 0 0 4px;
  font-size: 16px;
`;

const Hint = styled.p`
  margin: 0;
  color: #cbd5e1;
  font-size: 13px;
  line-height: 1.4;
`;

const Status = styled.p`
  margin: 8px 0 0;
  color: #f5d76e;
  font-size: 12px;
  font-weight: 700;
`;

function badgeGroup(id: string) {
  if (id.startsWith("comment_")) return "comments";
  if (id.startsWith("two_power_")) return "streaks";
  return "problems";
}

export default function BadgesPage() {
  const { t } = useLanguage();
  const { uid: routeUid } = useParams<{ uid?: string }>();
  const subjectUid = routeUid ? decodeURIComponent(routeUid) : null;
  usePageTitle(t("badges.title"));
  const [earned, setEarned] = useState<Set<string>>(new Set());
  const [commentCount, setCommentCount] = useState(0);

  useEffect(() => {
    let active = true;
    const load = (uid: string) => {
      void getUserDocument(uid).then((snapshot) => {
        if (!active || !snapshot?.exists()) return;
        const data = snapshot.data();
        const solved = Array.isArray(data.solvedProblems)
          ? data.solvedProblems.filter(
              (item: unknown): item is number => typeof item === "number" && Number.isFinite(item)
            )
          : [];
        const streak = typeof data.streak === "number" && data.streak > 0 ? Math.floor(data.streak) : 0;
        const comments = commentCountFrom(data.commentCount);
        const stored = Array.isArray(data.badges)
          ? data.badges.filter((item: unknown): item is string => typeof item === "string")
          : null;
        setCommentCount(comments);
        setEarned(new Set(stored ?? earnedBadgeIds(solved.length, streak, comments)));
      });
    };

    if (subjectUid) {
      load(subjectUid);
      return () => {
        active = false;
      };
    }

    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!active || !user) return;
      load(user.uid);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [subjectUid]);

  const groups = [
    { id: "problems", title: t("badges.problems") },
    { id: "streaks", title: t("badges.streaks") },
    { id: "comments", title: t("badges.comments") },
  ];
  const profilePath = subjectUid ? `/profile/${encodeURIComponent(subjectUid)}` : "/profile";

  return (
    <>
      <SideMenu />
      <Page>
        <Header>
          <Title>{t("badges.title")}</Title>
          <Back to={profilePath}>{t("menu.profile")}</Back>
        </Header>
        {groups.map((group) => (
          <Section key={group.id}>
            <SectionTitle>{group.title}</SectionTitle>
            <Grid>
              {BADGE_CATALOG.filter((badge) => badgeGroup(badge.id) === group.id).map((badge) => {
                const has = earned.has(badge.id);
                return (
                  <Card key={badge.id} $earned={has}>
                    <Name>{badge.name}</Name>
                    <Hint>{badge.description}</Hint>
                    <Status>
                      {has ? t("badges.earned") : t("badges.locked")}
                      {badge.id.startsWith("comment_")
                        ? ` · ${t("badges.commentProgress", { count: commentCount })}`
                        : ""}
                    </Status>
                  </Card>
                );
              })}
            </Grid>
          </Section>
        ))}
      </Page>
    </>
  );
}
