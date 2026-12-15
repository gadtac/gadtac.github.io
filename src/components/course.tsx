import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  doc,
  getDoc,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import { claimEditAccess } from "../game/edit-share";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import { stripPearlMarkers } from "./editor-settings-modal";
import { DIFFICULTY_COLORS } from "../game/difficulty";
import {
  courseItemKey,
  parseCompletedKeys,
  parseCourseItems,
  type Course,
  type CourseItem,
} from "../game/courses";
import { syncCourseItemAccess } from "../game/course-item-access";
import { RatedNickname } from "./rated-nickname";
import SideMenu from "./sidemenu";
import CourseDiscussion from "./course-discussion";

const Page = styled.main`
  width: min(1180px, calc(100% - 32px));
  margin: 84px auto 40px;
  color: #e8edf2;
`;

const Header = styled.header`
  margin-bottom: 18px;
`;

const BackLink = styled(Link)`
  color: #9dc5e8;
  text-decoration: none;
  font-size: 14px;

  &:hover {
    text-decoration: underline;
  }
`;

const Title = styled.h1`
  margin: 10px 0 6px;
  color: #fff;
  font-size: 28px;
`;

const Meta = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin: 0;
  color: #9aa4af;
  font-size: 14px;
`;

const Description = styled.p`
  margin: 12px 0 0;
  color: #c5d0db;
  line-height: 1.55;
  white-space: pre-wrap;
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;

  @media (max-width: 800px) {
    grid-template-columns: 1fr;
  }
`;

const Outline = styled.ol`
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 12px;
  list-style: none;
  background: #17191c;
  border: 1px solid #303943;
  border-radius: 10px;
`;

const OutlineButton = styled.button<{ $active: boolean; $done: boolean }>`
  width: 100%;
  padding: 9px 10px;
  color: ${({ $done }) => ($done ? "#b7d7c4" : "#e8edf2")};
  background: ${({ $active }) => ($active ? "#2a4258" : "#111417")};
  border: 1px solid ${({ $active }) => ($active ? "#78a6ce" : "#343d46")};
  border-radius: 8px;
  font: inherit;
  text-align: left;
  cursor: pointer;
`;

const StepLabel = styled.span`
  display: block;
  color: #8fa0b0;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const Panel = styled.section`
  min-width: 0;
  padding: 18px 18px 16px;
  background: #17191c;
  border: 1px solid #303943;
  border-radius: 10px;
`;

const StepTitle = styled.h2`
  margin: 0 0 12px;
  color: #fff;
  font-size: 22px;
`;

const MarkdownBody = styled.div`
  color: #dce5ee;
  font-size: 16px;
  line-height: 1.65;
  overflow-wrap: anywhere;

  p,
  ul,
  ol {
    margin: 0 0 12px;
  }

  pre {
    white-space: pre-wrap;
  }
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
`;

const Button = styled.button<{ $primary?: boolean }>`
  min-height: 40px;
  padding: 0 14px;
  color: #fff;
  background: ${({ $primary }) => ($primary ? "#35516a" : "#242a30")};
  border: 1px solid ${({ $primary }) => ($primary ? "#78a6ce" : "#4a5661")};
  border-radius: 8px;
  font: inherit;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const SolveLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 14px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 8px;
  text-decoration: none;
  font-weight: 600;
`;

const Missing = styled.p`
  margin: 0;
  color: #ffb4b4;
`;

const Empty = styled.p`
  margin: 0;
  color: #aab4be;
`;

const DifficultyMark = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-weight: 800;
`;

function NoteMarkdown({ source }: { source: string }) {
  const cleaned = stripPearlMarkers(source);
  return (
    <MarkdownBody>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeKatex]}
      >
        {cleaned}
      </ReactMarkdown>
    </MarkdownBody>
  );
}

export default function CoursePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams] = useSearchParams();
  const user = auth.currentUser;
  const [course, setCourse] = useState<Course | null>(null);
  const [missing, setMissing] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [noteBody, setNoteBody] = useState<string | null>(null);
  const [problemBody, setProblemBody] = useState<{
    title: string;
    context: string;
    difficulty?: string;
  } | null>(null);
  const [itemMissing, setItemMissing] = useState(false);
  const [loadingItem, setLoadingItem] = useState(false);

  usePageTitle(course?.name, t("courses.title"));

  useEffect(() => {
    const token = searchParams.get("edit");
    if (!courseId || !token || !user) return;
    void claimEditAccess("courses", courseId, user.uid, token).catch((claimError) => {
      console.error(claimError);
    });
  }, [courseId, searchParams, user]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!courseId) {
        setMissing(true);
        return;
      }
      try {
        const snapshot = await getDoc(doc(db, "courses", courseId));
        if (!snapshot.exists()) {
          if (active) setMissing(true);
          return;
        }
        const data = snapshot.data();
        const ownerUID = typeof data.ownerUID === "string" ? data.ownerUID : "";
        const isPublic = data.isPublic === true;
        const sharedWith = Array.isArray(data.sharedWith)
          ? data.sharedWith.filter((uid): uid is string => typeof uid === "string")
          : [];
        const linkAccess = data.linkAccess === true;
        if (
          !isPublic &&
          !linkAccess &&
          ownerUID !== auth.currentUser?.uid &&
          !sharedWith.includes(auth.currentUser?.uid ?? "")
        ) {
          if (active) setForbidden(true);
          return;
        }
        const loaded: Course = {
          id: snapshot.id,
          name: typeof data.name === "string" ? data.name : "Untitled course",
          description: typeof data.description === "string" ? data.description : "",
          ownerUID,
          ownerName: typeof data.ownerName === "string" ? data.ownerName : "",
          items: parseCourseItems(data.items),
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0,
          isPublic,
          sharedWith,
          linkAccess,
        };
        if (ownerUID && ownerUID === auth.currentUser?.uid) {
          try {
            await syncCourseItemAccess(ownerUID, snapshot.id);
          } catch (syncError) {
            console.error("Could not sync course item access:", syncError);
          }
        }
        if (active) setCourse(loaded);

        const progressUid = auth.currentUser?.uid;
        if (progressUid) {
          const progress = await getDoc(
            doc(db, "courses", snapshot.id, "progress", progressUid)
          );
          if (progress.exists() && active) {
            const progressData = progress.data();
            setCompleted(parseCompletedKeys(progressData.completed));
            if (typeof progressData.currentIndex === "number") {
              setIndex(
                Math.min(
                  Math.max(0, progressData.currentIndex),
                  Math.max(0, loaded.items.length - 1)
                )
              );
            }
          }
        }
        const requestedStep = Number(searchParams.get("step"));
        if (Number.isInteger(requestedStep) && loaded.items.length > 0) {
          setIndex(Math.min(Math.max(0, requestedStep), loaded.items.length - 1));
        }
      } catch (error) {
        console.error(error);
        if (active) setMissing(true);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [courseId]);

  const item: CourseItem | undefined = course?.items[index];

  useEffect(() => {
    let active = true;
    const loadItem = async () => {
      if (!item) {
        setNoteBody(null);
        setProblemBody(null);
        setItemMissing(false);
        return;
      }
      setLoadingItem(true);
      setItemMissing(false);
      setNoteBody(null);
      setProblemBody(null);
      try {
        if (item.type === "note") {
          const snapshot = await getDoc(doc(db, "notebooks", item.id));
          if (!active) return;
          if (!snapshot.exists()) {
            setItemMissing(true);
            return;
          }
          const context = snapshot.data().context;
          setNoteBody(typeof context === "string" ? context : "");
        } else {
          const snapshot = await getDoc(doc(db, "localProblems", item.id));
          if (!active) return;
          if (!snapshot.exists()) {
            setItemMissing(true);
            return;
          }
          const data = snapshot.data();
          setProblemBody({
            title: typeof data.title === "string" ? data.title : item.title,
            context: typeof data.context === "string" ? data.context : "",
            difficulty: typeof data.difficulty === "string" ? data.difficulty : item.difficulty,
          });
        }
      } catch (error) {
        console.error(error);
        if (active) setItemMissing(true);
      } finally {
        if (active) setLoadingItem(false);
      }
    };
    void loadItem();
    return () => {
      active = false;
    };
  }, [item]);

  const completedSet = useMemo(() => new Set(completed), [completed]);
  const currentKey = item ? courseItemKey(item) : "";
  const done = currentKey ? completedSet.has(currentKey) : false;

  const persistProgress = async (nextCompleted: string[], nextIndex: number) => {
    if (!user || !course) return;
    await setDoc(
      doc(db, "courses", course.id, "progress", user.uid),
      {
        completed: nextCompleted,
        currentIndex: nextIndex,
      },
      { merge: true }
    );
  };

  const goTo = (nextIndex: number) => {
    if (!course) return;
    const clamped = Math.min(Math.max(0, nextIndex), course.items.length - 1);
    setIndex(clamped);
    void persistProgress(completed, clamped);
  };

  const markDone = async () => {
    if (!item || !currentKey) return;
    const next = completedSet.has(currentKey)
      ? completed.filter((key) => key !== currentKey)
      : [...completed, currentKey];
    setCompleted(next);
    await persistProgress(next, index);
  };

  if (missing) {
    return (
      <>
        <SideMenu />
        <Page>
          <Empty>{t("courses.notFound")}</Empty>
        </Page>
      </>
    );
  }

  if (forbidden) {
    return (
      <>
        <SideMenu />
        <Page>
          <Empty>{t("courses.privateCourse")}</Empty>
        </Page>
      </>
    );
  }

  if (!course) {
    return (
      <>
        <SideMenu />
        <Page>
          <Empty>{t("courses.loading")}</Empty>
        </Page>
      </>
    );
  }

  return (
    <>
      <SideMenu />
      <Page>
        <Header>
          <BackLink to="/courses">{t("courses.back")}</BackLink>
          <Title>{course.name}</Title>
          <Meta>
            <RatedNickname uid={course.ownerUID} name={course.ownerName} />
            <span>
              {t("courses.progress", {
                done: completed.filter((key) =>
                  course.items.some((entry) => courseItemKey(entry) === key)
                ).length,
                total: course.items.length,
              })}
            </span>
          </Meta>
          {course.description ? <Description>{course.description}</Description> : null}
        </Header>

        {course.items.length === 0 ? (
          <Empty>{t("courses.emptyItems")}</Empty>
        ) : (
          <Layout>
            <Outline>
              {course.items.map((entry, entryIndex) => (
                <li key={`${courseItemKey(entry)}-${entryIndex}`}>
                  <OutlineButton
                    type="button"
                    $active={entryIndex === index}
                    $done={completedSet.has(courseItemKey(entry))}
                    onClick={() => goTo(entryIndex)}
                  >
                    <StepLabel>
                      {entryIndex + 1}.{" "}
                      {entry.type === "note"
                        ? t("courses.itemNote")
                        : t("courses.itemProblem")}
                    </StepLabel>
                    {entry.title}
                  </OutlineButton>
                </li>
              ))}
            </Outline>

            <Panel>
              <StepTitle>
                {t("courses.step", { current: index + 1, total: course.items.length })}
                {": "}
                {item?.title}
              </StepTitle>
              {loadingItem ? (
                <Empty>{t("common.loading")}</Empty>
              ) : itemMissing || !item ? (
                <Missing>{t("courses.unavailable")}</Missing>
              ) : item.type === "note" ? (
                <NoteMarkdown source={noteBody ?? ""} />
              ) : (
                <>
                  {problemBody?.difficulty && problemBody.difficulty !== "0" ? (
                    <p>
                      <DifficultyMark
                        $color={DIFFICULTY_COLORS[problemBody.difficulty] || "#dce8f3"}
                      >
                        {problemBody.difficulty}
                      </DifficultyMark>
                    </p>
                  ) : null}
                  <NoteMarkdown source={problemBody?.context ?? ""} />
                </>
              )}

              <Actions>
                <Button type="button" disabled={index === 0} onClick={() => goTo(index - 1)}>
                  {t("courses.previous")}
                </Button>
                <Button
                  type="button"
                  disabled={index >= course.items.length - 1}
                  onClick={() => goTo(index + 1)}
                >
                  {t("courses.next")}
                </Button>
                {item?.type === "local" ? (
                  <SolveLink
                    to={`/view-local-problem/${encodeURIComponent(item.id)}?course=${encodeURIComponent(course.id)}&step=${index}`}
                  >
                    {t("courses.solve")}
                  </SolveLink>
                ) : null}
                <Button type="button" $primary onClick={() => void markDone()}>
                  {done ? t("courses.done") : t("courses.markDone")}
                </Button>
                {course.ownerUID === user?.uid ? (
                  <Button type="button" onClick={() => navigate("/courses")}>
                    {t("courses.edit")}
                  </Button>
                ) : null}
              </Actions>
            </Panel>
          </Layout>
        )}
        <CourseDiscussion courseId={course.id} />
      </Page>
    </>
  );
}
