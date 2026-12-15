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
import { subtaskListOf } from "../game/answer-kind";
import { DIFFICULTY_COLORS, displayDifficulty } from "../game/difficulty";
import { ResultPager } from "./result-pager";
import { SubtaskBadge } from "./problem-board";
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
  hasSubtasks: boolean;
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

const FilterRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
`;

const SearchInput = styled.input`
  flex: 1 1 220px;
  width: auto;
  min-width: 180px;
  max-width: 360px;
  margin: 0;
  padding: 10px 12px;
  color: #fff;
  background: #101316;
  border: 1px solid #454f59;
  border-radius: 7px;
  font: inherit;
  box-sizing: border-box;
`;

const DifficultySelect = styled.select`
  flex: 0 0 140px;
  width: 140px;
  margin: 0;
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
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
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
            difficulty: displayDifficulty({
              difficulty: typeof data.difficulty === "string" ? data.difficulty : "",
              communityDifficulty:
                typeof data.communityDifficulty === "string" ? data.communityDifficulty : "",
            }),
            tags: normalizeProblemTags(data.tags),
            hasSubtasks: subtaskListOf(data.subtasks).length > 0,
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
  const tagText = tagFilter.trim().toLocaleLowerCase();
  const wantsSubtasks = tagText === "#subtask" || tagText === "subtask";
  const filteredProblems = problems.filter((problem) => {
    const matchesSearch = `${problem.title} ${problem.ownerName} ${problem.difficulty} ${problem.tags.join(" ")}`
      .toLocaleLowerCase()
      .includes(searchText);
    const matchesDifficulty = !difficultyFilter || problem.difficulty === difficultyFilter;
    const matchesTag =
      !tagText ||
      (wantsSubtasks
        ? problem.hasSubtasks
        : problem.tags.some((tag) => tag.toLocaleLowerCase().includes(tagText)));
    return matchesSearch && matchesDifficulty && matchesTag;
  });
  const pageCount = Math.max(1, Math.ceil(filteredProblems.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleProblems = filteredProblems.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <>
      <SideMenu />
      <Page>
        <Heading>{t("localProblemCommunity.title")}</Heading>
        <Intro>{t("localProblemCommunity.intro")}</Intro>
        <FilterRow>
          <SearchInput
            type="search"
            aria-label={t("localProblemCommunity.search")}
            placeholder={t("localProblemCommunity.search")}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <SearchInput
            type="search"
            aria-label={t("playground.tags")}
            placeholder={`${t("playground.tags")} / #subtask`}
            value={tagFilter}
            onChange={(event) => {
              setTagFilter(event.target.value);
              setPage(1);
            }}
          />
          <DifficultySelect
            aria-label={t("localProblem.difficulty")}
            value={difficultyFilter}
            onChange={(event) => {
              setDifficultyFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("localProblem.difficulty")}</option>
            {["0", "N", "Z", "Q", "R", "C", "H", "O", "S"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </DifficultySelect>
        </FilterRow>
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
            {visibleProblems.map((problem) => (
              <ProblemCard key={problem.id}>
                <ProblemInfo>
                  <ProblemTitle to={`/view-local-problem/${encodeURIComponent(problem.id)}`}>
                    {problem.title}
                    {problem.hasSubtasks ? <SubtaskBadge>{t("problems.subtask")}</SubtaskBadge> : null}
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
        {filteredProblems.length > 0 ? (
          <ResultPager
            page={safePage}
            pageCount={pageCount}
            pageSize={pageSize}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        ) : null}
      </Page>
    </>
  );
}
