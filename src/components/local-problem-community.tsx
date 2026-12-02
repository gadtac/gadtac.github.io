import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  getDocs,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import styled from "styled-components";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";
import { useLanguage } from "../language";
import { normalizeProblemTags } from "../game/problem-tags";
import { DIFFICULTY_COLORS } from "../game/difficulty";
import { usePageTitle } from "../page-title";
import { RatedNickname } from "./rated-nickname";
import SideMenu from "./sidemenu";

type PublicLocalProblem = {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  difficulty: string;
  tags: string[];
  createdAt: number;
};

const Page = styled.main`
  width: min(1120px, calc(100% - 40px));
  margin: 92px auto 40px;
  color: #e8edf2;
`;

const Heading = styled.h1`
  margin: 0 0 8px;
  color: #fff;
  font-size: 28px;
`;

const Intro = styled.p`
  margin: 0 0 24px;
  color: #aab4be;
  line-height: 1.5;
`;

const SearchInput = styled.input`
  width: min(100%, 420px);
  margin-bottom: 18px;
  padding: 10px 12px;
  color: #fff;
  background: #101316;
  border: 1px solid #454f59;
  border-radius: 7px;
  font: inherit;
`;

const ProblemList = styled.div`
  display: grid;
  gap: 12px;
`;

const ProblemCard = styled.article`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border: 1px solid #303943;
  border-radius: 10px;
  background: #17191c;

  @media (max-width: 640px) {
    align-items: flex-start;
    flex-direction: column;
  }
`;

const ProblemInfo = styled.div`
  display: grid;
  gap: 8px;
  min-width: 0;
`;

const ProblemTitle = styled(Link)`
  overflow: hidden;
  color: #fff;
  font-size: 18px;
  font-weight: 700;
  text-overflow: ellipsis;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: #a9d2f3;
  }
`;

const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: #aab4be;
  font-size: 13px;
`;

const Tags = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Tag = styled.span`
  padding: 3px 8px;
  border: 1px solid #364451;
  border-radius: 999px;
  color: #c5d7e5;
  font-size: 12px;
`;

const OpenLink = styled(Link)`
  flex: 0 0 auto;
  padding: 9px 13px;
  border: 1px solid #78a6ce;
  border-radius: 7px;
  background: #35516a;
  color: #fff;
  font-weight: 600;
  text-decoration: none;
`;

const Message = styled.p`
  margin: 0;
  padding: 18px;
  border: 1px solid #303943;
  border-radius: 8px;
  background: #17191c;
  color: #aab4be;
`;

const ErrorMessage = styled(Message)`
  color: #ffb4b4;
`;

export default function LocalProblemCommunity() {
  const { t } = useLanguage();
  const [problems, setProblems] = useState<PublicLocalProblem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  usePageTitle(t("localProblemCommunity.title"));

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const snapshot = await getDocs(
          query(collection(db, "localProblems"), where("isPublic", "==", true))
        );
        const results = snapshot.docs.flatMap((entry) => {
          const data = entry.data();
          if (typeof data.title !== "string" || !data.title.trim()) return [];
          return [{
            id: entry.id,
            title: data.title.trim(),
            ownerId: typeof data.ownerId === "string" ? data.ownerId : "",
            ownerName: typeof data.ownerName === "string" ? data.ownerName : "",
            difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
            tags: normalizeProblemTags(data.tags),
            createdAt: data.timestamp instanceof Timestamp ? data.timestamp.toMillis() : 0,
          }];
        }).sort((left, right) => right.createdAt - left.createdAt);
        const ownerIds = [...new Set(results.map((problem) => problem.ownerId).filter(Boolean))];
        const nicknames = new Map<string, string>();
        await Promise.all(
          ownerIds.map(async (uid) => {
            const profile = await getUserDocument(uid);
            const nickname = profile?.data()?.nickname;
            if (typeof nickname === "string" && nickname.trim()) {
              nicknames.set(uid, nickname.trim());
            }
          })
        );
        if (active) {
          setProblems(
            results.map((problem) => ({
              ...problem,
              ownerName:
                nicknames.get(problem.ownerId) || problem.ownerName || "GADTAC user",
            }))
          );
        }
      } catch (loadError) {
        console.error("Could not load public local problems:", loadError);
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t("localProblemCommunity.loadError")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  const searchText = search.trim().toLocaleLowerCase();
  const filteredProblems = problems.filter((problem) =>
    `${problem.title} ${problem.ownerName} ${problem.difficulty} ${problem.tags.join(" ")}`
      .toLocaleLowerCase()
      .includes(searchText)
  );

  return (
    <>
      <SideMenu />
      <Page>
        <Heading>{t("localProblemCommunity.title")}</Heading>
        <Intro>{t("localProblemCommunity.intro")}</Intro>
        <SearchInput
          type="search"
          aria-label={t("localProblemCommunity.search")}
          placeholder={t("localProblemCommunity.search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {error ? (
          <ErrorMessage>{error}</ErrorMessage>
        ) : loading ? (
          <Message>{t("common.loading")}</Message>
        ) : filteredProblems.length === 0 ? (
          <Message>
            {searchText ? t("search.noResults") : t("localProblemCommunity.empty")}
          </Message>
        ) : (
          <ProblemList>
            {filteredProblems.map((problem) => (
              <ProblemCard key={problem.id}>
                <ProblemInfo>
                  <ProblemTitle to={`/view-local-problem/${encodeURIComponent(problem.id)}`}>
                    {problem.title}
                  </ProblemTitle>
                  <Meta>
                    <RatedNickname
                      uid={problem.ownerId || undefined}
                      name={problem.ownerName || "GADTAC user"}
                    />
                    <span
                      style={{
                        color: DIFFICULTY_COLORS[problem.difficulty] || "#dce8f3",
                        fontWeight: 700,
                      }}
                    >
                      {t("localProblem.difficulty")}: {problem.difficulty}
                    </span>
                  </Meta>
                  {problem.tags.length > 0 && (
                    <Tags aria-label={t("localProblem.tags")}>
                      {problem.tags.map((tag, index) => (
                        <Tag key={`${problem.id}-${tag}-${index}`}>{tag}</Tag>
                      ))}
                    </Tags>
                  )}
                </ProblemInfo>
                <OpenLink to={`/view-local-problem/${encodeURIComponent(problem.id)}`}>
                  {t("localProblemCommunity.open")}
                </OpenLink>
              </ProblemCard>
            ))}
          </ProblemList>
        )}
      </Page>
    </>
  );
}
