import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { getAuth } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { DIFFICULTY_COLORS, DIFFICULTY_VOTES } from "../game/difficulty";
import { getOrCreateEditToken } from "../game/edit-share";
import { projectAccent } from "../game/project-accent";
import {
  loadOwnedProjects,
  loadVisibleSharedProjects,
  type PortfolioProject,
  type ProjectKind,
} from "../game/shared-projects";
import {
  type AttachableProblem,
  loadAttachableCourses,
  loadAttachableSets,
  loadCreatedLocalProblems,
  loadOfficialProblems,
  loadSolvedLocalProblems,
  loadSolvedOfficialProblems,
  matchesAttachQuery,
} from "../game/attachable-problems";
import { loadSavedUtterances, savedUtteranceMarkdown } from "../game/saved-utterances";
import { PORTFOLIO_LABELS } from "./portfolio-body";
import { useLanguage } from "../language";

type LibraryTab = "mine" | "shared" | "problems" | "myCourses" | "otherCourses" | "discussions";

const TABS: LibraryTab[] = ["mine", "shared", "problems", "myCourses", "otherCourses", "discussions"];

const Wrap = styled.div`
  position: relative;
  flex: none;
`;

const AttachButton = styled.button<{ $toolbar?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: none;
  height: ${({ $toolbar }) => ($toolbar ? "30px" : "32px")};
  padding: 0 12px;
  border: 1px solid ${({ $toolbar }) => ($toolbar ? "#3a3a3a" : "#45515e")};
  border-radius: ${({ $toolbar }) => ($toolbar ? "6px" : "999px")};
  background: ${({ $toolbar }) => ($toolbar ? "#252525" : "#18212a")};
  color: #fff;
  font: inherit;
  font-size: ${({ $toolbar }) => ($toolbar ? "13px" : "12px")};
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    border-color: #1d9bf0;
    color: #fff;
  }
`;

const Panel = styled.div`
  position: fixed;
  z-index: 4000;
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr);
  gap: 10px;
  width: min(520px, 92vw);
  max-height: min(560px, 72vh);
  padding: 12px;
  overflow: hidden;
  background: #151b22;
  border: 1px solid #3a4a5c;
  border-radius: 14px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
`;

const Tabs = styled.div`
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
`;

const TabButton = styled.button<{ $active?: boolean }>`
  flex: none;
  padding: 6px 10px;
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#45515e")};
  border-radius: 999px;
  background: ${({ $active }) => ($active ? "#1d9bf0" : "#10161c")};
  color: ${({ $active }) => ($active ? "#fff" : "#c5d4e3")};
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
`;

const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0c0c0c;
  color: #fff;
  font: inherit;
  font-size: 13px;
  box-sizing: border-box;
`;

const FilterSelect = styled.select`
  min-width: 0;
  flex: 1;
  padding: 7px 8px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0c0c0c;
  color: #fff;
  font: inherit;
  font-size: 12px;
`;

const Results = styled.div`
  display: grid;
  gap: 8px;
  min-height: 0;
  overflow-y: auto;
  align-content: start;
`;

const Card = styled.div`
  display: grid;
  grid-template-columns: 7px minmax(0, 1fr);
  width: 100%;
  min-height: 64px;
  overflow: hidden;
  border: 1px solid #2d3a48;
  border-radius: 12px;
  background: #101820;
  color: inherit;

  &:hover {
    border-color: #5b7c99;
    background: #16202a;
  }
`;

const CardColumn = styled.div`
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
  padding: 12px 12px 16px;
`;

const CardMain = styled.button`
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
`;

const Accent = styled.span<{ $color: string }>`
  background: ${({ $color }) => $color};
`;

const TitleRow = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #f2f6fa;
  font-size: 14px;
  font-weight: 700;
`;

const KindChip = styled.span<{ $color: string }>`
  padding: 2px 7px;
  border-radius: 999px;
  background: ${({ $color }) => `${$color}24`};
  color: ${({ $color }) => $color};
  font-size: 11px;
  font-weight: 800;
`;

const SharedBadge = styled.span`
  padding: 2px 7px;
  border-radius: 999px;
  background: #f5c518;
  color: #1a1400;
  font-size: 11px;
  font-weight: 800;
`;

const Meta = styled.span`
  color: #9eacba;
  font-size: 12px;
  overflow-wrap: anywhere;
`;

const CardActions = styled.span`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const MiniButton = styled.button`
  padding: 4px 8px;
  border: 1px solid #405669;
  border-radius: 999px;
  background: #243746;
  color: #fff;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: wait;
  }
`;

const Empty = styled.div`
  padding: 22px 8px;
  color: #8d9aa8;
  font-size: 13px;
  text-align: center;
`;

const ErrorText = styled.div`
  color: #ff8a8a;
  font-size: 13px;
`;

function kindLabel(kind: ProjectKind) {
  if (kind === "localProblem") return "Local problem";
  return PORTFOLIO_LABELS[kind];
}

function projectHref(project: PortfolioProject, editToken?: string) {
  if (project.collection === "localProblems") {
    const params = new URLSearchParams({ localProblem: project.id });
    if (editToken) params.set("edit", editToken);
    return editToken
      ? `/notes?${params.toString()}`
      : `/view-local-problem/${encodeURIComponent(project.id)}`;
  }
  const params = new URLSearchParams();
  if (editToken) params.set("edit", editToken);
  const query = params.toString();
  return `/notes/${encodeURIComponent(project.id)}${query ? `?${query}` : ""}`;
}

function projectItem(project: PortfolioProject, href: string): AttachableProblem {
  return {
    kind: "project",
    id: project.id,
    title: project.title,
    difficulty: "",
    tags: [],
    meta: kindLabel(project.kind),
    href,
    accent: projectAccent(`${project.collection}:${project.id}`),
    shared: project.shared,
    linkAccess: project.linkAccess,
    owned: !project.shared,
    canEdit: project.access === "edit",
    projectCollection: project.collection,
  };
}

export default function AttachLibrary({
  placement = "down",
  appearance = "pill",
  currentProjectId = null,
  onPick,
}: {
  mode: "markdown" | "reference";
  placement?: "up" | "down";
  appearance?: "pill" | "toolbar";
  currentProjectId?: string | null;
  onPick: (item: AttachableProblem) => void;
}) {
  const { t } = useLanguage();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<LibraryTab>("mine");
  const [queryText, setQueryText] = useState("");
  const [source, setSource] = useState("all");
  const [status, setStatus] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AttachableProblem[]>([]);
  const [ownedProjects, setOwnedProjects] = useState<PortfolioProject[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const preferredWidth = Math.min(520, window.innerWidth * 0.92);
      if (appearance === "toolbar") {
        const width = Math.min(preferredWidth, Math.max(220, rect.left - 16));
        const left = Math.max(8, rect.left - width - 8);
        const maxHeight = Math.min(560, window.innerHeight * 0.72);
        const top = Math.max(8, Math.min(rect.top, window.innerHeight - maxHeight - 8));
        setPanelStyle({ left, width, top });
        return;
      }
      const width = preferredWidth;
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = placement === "up" || (spaceBelow < 320 && spaceAbove > spaceBelow);
      if (openUp) {
        setPanelStyle({ left, width, bottom: window.innerHeight - rect.top + 8 });
      } else {
        setPanelStyle({ left, width, top: rect.bottom + 8 });
      }
    };
    updatePosition();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if ((event.target as HTMLElement | null)?.closest("[data-attach-library-panel]")) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, placement, appearance]);

  useEffect(() => {
    if (!open) return;
    const uid = getAuth().currentUser?.uid;
    if (!uid) {
      setItems([]);
      return;
    }
    let alive = true;
    setLoading(true);
    setError("");
    const load = async () => {
      try {
        if (tab === "mine" || tab === "shared") {
          const projects =
            tab === "mine" ? await loadOwnedProjects(uid) : await loadVisibleSharedProjects(uid);
          if (!alive) return;
          if (tab === "mine") setOwnedProjects(projects);
          setItems(
            projects
              .filter((project) => project.id !== currentProjectId)
              .map((project) => projectItem(project, projectHref(project)))
          );
          return;
        }
        if (tab === "problems") {
          const [official, solvedOfficial, createdLocal, solvedLocal] = await Promise.all([
            loadOfficialProblems(),
            loadSolvedOfficialProblems(uid),
            loadCreatedLocalProblems(uid),
            loadSolvedLocalProblems(uid),
          ]);
          if (!alive) return;
          const solvedNumbers = new Set(solvedOfficial.map((problem) => problem.number));
          const solvedIds = new Set(solvedLocal.map((problem) => problem.id));
          const merged = new Map<string, AttachableProblem>();
          for (const problem of official) {
            merged.set(`gadtac:${problem.number}`, {
              ...problem,
              solved: solvedNumbers.has(problem.number),
              accent: projectAccent(`gadtac:${problem.number ?? problem.id}`),
            });
          }
          for (const problem of [...createdLocal, ...solvedLocal]) {
            merged.set(`local:${problem.id}`, {
              ...problem,
              solved: solvedIds.has(problem.id),
              accent: projectAccent(`local:${problem.id}`),
            });
          }
          setItems([...merged.values()]);
          return;
        }
        if (tab === "myCourses" || tab === "otherCourses") {
          const [courses, sets] = await Promise.all([
            loadAttachableCourses(uid),
            loadAttachableSets(uid),
          ]);
          if (!alive) return;
          setItems(
            [...courses, ...sets]
              .filter((item) =>
                tab === "myCourses" ? item.ownerUID === uid : item.ownerUID !== uid
              )
              .map((item) => ({ ...item, accent: projectAccent(`${item.kind}:${item.id}`) }))
          );
          return;
        }
        const utterances = await loadSavedUtterances(uid);
        if (!alive) return;
        setItems(
          utterances.map((utterance) => ({
            kind: "quote" as const,
            id: utterance.id,
            title: utterance.author || "Unknown",
            difficulty: "",
            tags: [],
            meta: utterance.sourceTitle || utterance.source,
            quote: savedUtteranceMarkdown(utterance),
            accent: projectAccent(`quote:${utterance.id}`),
            href: "",
          }))
        );
      } catch (loadError) {
        console.error("Could not load attach library:", loadError);
        if (alive) {
          setItems([]);
          setError(t("notes.attachError"));
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [open, tab, currentProjectId, t]);

  const visible = items.filter((item) => {
    if (tab === "problems") {
      if (source === "official" && item.kind !== "gadtac") return false;
      if (source === "local" && item.kind !== "local") return false;
      if (status === "solved" && !item.solved) return false;
      if (status === "unsolved" && item.solved) return false;
      if (difficulty !== "all" && item.difficulty !== difficulty) return false;
    }
    if (tab === "discussions") {
      const haystack = `${item.title} ${item.meta ?? ""} ${item.quote ?? ""}`.toLowerCase();
      const tokens = queryText.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return tokens.every((token) => haystack.includes(token));
    }
    return matchesAttachQuery(item, queryText);
  });

  const finish = (item: AttachableProblem) => {
    onPick(item);
    setOpen(false);
  };

  const attachProject = async (item: AttachableProblem, linkMode: "view" | "edit") => {
    const project =
      (tab === "mine" ? ownedProjects : []).find(
        (entry) => entry.id === item.id && entry.collection === item.projectCollection
      ) ?? null;
    const collectionName = item.projectCollection ?? project?.collection;
    if (!collectionName) return;
    if (linkMode === "edit") {
      if (!window.confirm(t("notes.editLinkWarning"))) return;
    }
    setBusyId(item.id);
    setError("");
    try {
      let href = item.href || "";
      if (linkMode === "edit") {
        const token = await getOrCreateEditToken(collectionName, item.id);
        href = projectHref(
          {
            id: item.id,
            collection: collectionName,
            kind: collectionName === "localProblems" ? "localProblem" : "notebook",
            title: item.title,
            ownerId: "",
            linkAccess: item.linkAccess === true,
            access: "edit",
            shared: item.shared === true,
          },
          token
        );
      } else if (item.owned && !item.linkAccess) {
        await updateDoc(doc(db, collectionName, item.id), { linkAccess: true });
        href = item.href || href;
      }
      finish({ ...item, href });
    } catch (attachError) {
      console.error("Could not attach project:", attachError);
      setError(attachError instanceof Error ? attachError.message : t("notes.attachError"));
    } finally {
      setBusyId(null);
    }
  };

  const tabLabel = (value: LibraryTab) => {
    if (value === "mine") return t("attach.mine");
    if (value === "shared") return t("attach.shared");
    if (value === "problems") return t("attach.problems");
    if (value === "myCourses") return t("attach.myCourses");
    if (value === "otherCourses") return t("attach.otherCourses");
    return t("attach.discussions");
  };

  return (
    <Wrap ref={wrapRef}>
      <AttachButton
        type="button"
        $toolbar={appearance === "toolbar"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((current) => !current);
          setError("");
        }}
      >
        📎 {t("chat.attachProblem")}
      </AttachButton>
      {open &&
        createPortal(
          <Panel role="dialog" aria-label={t("chat.attachProblem")} data-attach-library-panel style={panelStyle}>
            <Tabs>
              {TABS.map((value) => (
                <TabButton key={value} type="button" $active={tab === value} onClick={() => setTab(value)}>
                  {tabLabel(value)}
                </TabButton>
              ))}
            </Tabs>
            <SearchInput
              value={queryText}
              onChange={(event) => setQueryText(event.target.value)}
              placeholder={t("attach.search")}
            />
            {tab === "problems" ? (
              <Filters>
                <FilterSelect
                  aria-label={t("attach.source")}
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                >
                  <option value="all">{t("attach.all")}</option>
                  <option value="official">{t("attach.official")}</option>
                  <option value="local">{t("attach.local")}</option>
                </FilterSelect>
                <FilterSelect
                  aria-label={t("attach.status")}
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="all">{t("attach.all")}</option>
                  <option value="solved">{t("attach.solved")}</option>
                  <option value="unsolved">{t("attach.unsolved")}</option>
                </FilterSelect>
                <FilterSelect
                  aria-label={t("attach.difficulty")}
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value)}
                >
                  <option value="all">{t("attach.difficulty")}</option>
                  {DIFFICULTY_VOTES.map((vote) => (
                    <option key={vote} value={vote}>
                      {vote}
                    </option>
                  ))}
                </FilterSelect>
              </Filters>
            ) : (
              <span />
            )}
            <Results>
              {error ? <ErrorText role="alert">{error}</ErrorText> : null}
              {loading ? (
                <Empty>{t("chat.attachLoading")}</Empty>
              ) : visible.length === 0 ? (
                <Empty>{t("chat.attachEmpty")}</Empty>
              ) : (
                visible.slice(0, 80).map((item) => {
                  const accent = item.accent || projectAccent(`${item.kind}:${item.id}`);
                  const title =
                    item.kind === "gadtac" && item.number != null
                      ? `${item.number} · ${item.title}`
                      : item.title;
                  const chip =
                    item.kind === "project"
                      ? item.meta
                      : item.kind === "gadtac"
                        ? `#${item.number ?? ""}`
                        : item.kind === "local"
                          ? t("attach.local")
                          : item.kind === "course"
                            ? t("chat.attachCourses")
                            : item.kind === "set"
                              ? t("chat.attachSets")
                              : t("attach.discussions");
                  const heading = (
                    <TitleRow>
                      <KindChip $color={accent}>{chip}</KindChip>
                      <span>{title}</span>
                      {item.shared ? <SharedBadge>{t("attach.sharedBadge")}</SharedBadge> : null}
                      {item.difficulty ? (
                        <KindChip $color={DIFFICULTY_COLORS[item.difficulty] || "#fff"}>
                          {item.difficulty}
                        </KindChip>
                      ) : null}
                    </TitleRow>
                  );
                  const detail =
                    item.kind === "quote" ? (
                      <Meta>{item.quote?.replace(/^>\s?/gm, "").trim().slice(0, 160)}</Meta>
                    ) : item.meta && item.kind !== "project" ? (
                      <Meta>{item.meta}</Meta>
                    ) : item.tags.length > 0 ? (
                      <Meta>{item.tags.join(", ")}</Meta>
                    ) : null;
                  return (
                    <Card key={`${item.kind}-${item.id}`}>
                      <Accent $color={accent} />
                      <CardColumn>
                        {item.kind === "project" ? (
                          <>
                            {heading}
                            {detail}
                            <CardActions>
                              <MiniButton
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => void attachProject(item, "view")}
                              >
                                {t("attach.viewLink")}
                              </MiniButton>
                              {item.canEdit ? (
                                <MiniButton
                                  type="button"
                                  disabled={busyId !== null}
                                  onClick={() => void attachProject(item, "edit")}
                                >
                                  {t("attach.editLink")}
                                </MiniButton>
                              ) : null}
                            </CardActions>
                          </>
                        ) : (
                          <CardMain type="button" disabled={busyId !== null} onClick={() => finish(item)}>
                            {heading}
                            {detail}
                          </CardMain>
                        )}
                      </CardColumn>
                    </Card>
                  );
                })
              )}
            </Results>
          </Panel>,
          document.body
        )}
    </Wrap>
  );
}
