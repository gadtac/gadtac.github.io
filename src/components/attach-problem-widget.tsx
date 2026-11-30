import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { getAuth } from "firebase/auth";
import { DIFFICULTY_COLORS } from "../game/difficulty";
import {
  type AttachTab,
  type AttachableProblem,
  loadAttachableCourses,
  loadAttachableSets,
  loadCreatedLocalProblems,
  loadOfficialProblems,
  loadSolvedLocalProblems,
  loadSolvedOfficialProblems,
  matchesAttachQuery,
} from "../game/attachable-problems";
import { useLanguage } from "../language";

const Wrap = styled.div`
  position: relative;
  flex: none;
`;

const AttachButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid #45515e;
  border-radius: 999px;
  background: #18212a;
  color: #dce8f3;
  font-size: 12px;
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
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 10px;
  width: min(420px, 86vw);
  max-height: min(420px, 60vh);
  padding: 12px;
  overflow: hidden;
  background: #151b22;
  border: 1px solid #3a4a5c;
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
`;

const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const TabButton = styled.button<{ $active?: boolean }>`
  padding: 5px 8px;
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#45515e")};
  border-radius: 999px;
  background: ${({ $active }) => ($active ? "#1d9bf0" : "#10161c")};
  color: ${({ $active }) => ($active ? "#fff" : "#c5d4e3")};
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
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

const Results = styled.div`
  display: grid;
  gap: 6px;
  min-height: 0;
  overflow-y: auto;
`;

const ResultButton = styled.button`
  display: grid;
  gap: 3px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #2d3a48;
  border-radius: 8px;
  background: #101820;
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: #5b7c99;
    background: #18232e;
  }
`;

const ResultTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  color: #f2f6fa;
  font-size: 13px;
  font-weight: 700;
`;

const Difficulty = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
`;

const ResultMeta = styled.div`
  color: #9eacba;
  font-size: 12px;
`;

const Empty = styled.div`
  padding: 18px 8px;
  color: #8d9aa8;
  font-size: 13px;
  text-align: center;
`;

const TABS: AttachTab[] = ["solved", "search", "solvedLocal", "myLocal", "courses", "sets"];

export default function AttachProblemWidget({
  onAttach,
  placement = "down",
}: {
  onAttach: (problem: AttachableProblem) => void;
  placement?: "up" | "down";
}) {
  const { t } = useLanguage();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AttachTab>("solved");
  const [queryText, setQueryText] = useState("");
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AttachableProblem[]>([]);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(420, window.innerWidth * 0.86);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      if (placement === "up") {
        setPanelStyle({ left, bottom: window.innerHeight - rect.top + 8 });
      } else {
        setPanelStyle({ left, top: rect.bottom + 8 });
      }
    };
    updatePosition();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if ((event.target as HTMLElement | null)?.closest("[data-attach-problem-panel]")) return;
      setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, placement]);

  useEffect(() => {
    if (!open) return;
    const uid = getAuth().currentUser?.uid;
    if (!uid) {
      setItems([]);
      return;
    }

    let alive = true;
    setLoading(true);
    const load = async () => {
      try {
        let next: AttachableProblem[] = [];
        if (tab === "search") next = await loadOfficialProblems();
        else if (tab === "solved") next = await loadSolvedOfficialProblems(uid);
        else if (tab === "solvedLocal") next = await loadSolvedLocalProblems(uid);
        else if (tab === "courses") next = await loadAttachableCourses(uid);
        else if (tab === "sets") next = await loadAttachableSets(uid);
        else next = await loadCreatedLocalProblems(uid);
        if (alive) setItems(next);
      } catch (error) {
        console.error("Error loading attachable problems:", error);
        if (alive) setItems([]);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [open, tab]);

  const visible = items.filter((problem) => matchesAttachQuery(problem, queryText)).slice(0, 60);

  const tabLabel = (value: AttachTab) => {
    if (value === "solved") return t("chat.attachSolved");
    if (value === "search") return t("chat.attachSearch");
    if (value === "solvedLocal") return t("chat.attachSolvedLocal");
    if (value === "courses") return t("chat.attachCourses");
    if (value === "sets") return t("chat.attachSets");
    return t("chat.attachMyLocal");
  };

  return (
    <Wrap ref={wrapRef}>
      <AttachButton type="button" onClick={() => setOpen((current) => !current)}>
        📎 {t("chat.attachProblem")}
      </AttachButton>
      {open &&
        createPortal(
        <Panel data-attach-problem-panel style={panelStyle}>
          <Tabs>
            {TABS.map((value) => (
              <TabButton
                key={value}
                type="button"
                $active={tab === value}
                onClick={() => setTab(value)}
              >
                {tabLabel(value)}
              </TabButton>
            ))}
          </Tabs>
          <SearchInput
            value={queryText}
            onChange={(event) => setQueryText(event.target.value)}
            placeholder={t("chat.attachSearchPlaceholder")}
          />
          <Results>
            {loading ? (
              <Empty>{t("chat.attachLoading")}</Empty>
            ) : visible.length === 0 ? (
              <Empty>{t("chat.attachEmpty")}</Empty>
            ) : (
              visible.map((problem) => (
                <ResultButton
                  key={`${problem.kind}-${problem.id}`}
                  type="button"
                  onClick={() => {
                    onAttach(problem);
                    setOpen(false);
                  }}
                >
                  <ResultTitle>
                    <span>
                      {problem.kind === "gadtac"
                        ? `${problem.number} - ${problem.title}`
                        : problem.title}
                    </span>
                    {problem.difficulty ? (
                      <Difficulty $color={DIFFICULTY_COLORS[problem.difficulty] || "#fff"}>
                        ({problem.difficulty})
                      </Difficulty>
                    ) : null}
                  </ResultTitle>
                  {(problem.meta || problem.tags.length > 0) && (
                    <ResultMeta>
                      {problem.meta
                        ? problem.meta
                        : `${t("chat.tags")}: ${problem.tags.join(", ")}`}
                    </ResultMeta>
                  )}
                </ResultButton>
              ))
            )}
          </Results>
        </Panel>,
        document.body
      )}
    </Wrap>
  );
}
