import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { getUserDocument } from "../user-document";
import { useLanguage } from "../language";
import { isNamelessScholarName, NAMELESS_SCHOLAR } from "../game/nameless-scholar";
import { normalizeProblemTags } from "../game/problem-tags";
import { DIFFICULTY_COLORS } from "../game/difficulty";
import {
  courseItemKey,
  parseCourseItems,
  serializeCourseItem,
  type Course,
  type CourseItem,
} from "../game/courses";
import { syncCourseItemAccess } from "../game/course-item-access";
import { RatedNickname } from "./rated-nickname";
import ResourceShareDialog from "./resource-share-dialog";
import { type SharedEditor } from "../game/edit-share";
import SideMenu from "./sidemenu";

type NoteOption = { id: string; title: string };
type LocalOption = {
  id: string;
  title: string;
  difficulty?: string;
  tags?: string[];
};

const Page = styled.main`
  width: min(1200px, calc(100% - 40px));
  margin: 92px auto 40px;
  color: #e8edf2;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
`;

const HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
`;

const PageTitle = styled.h1`
  margin: 0;
  color: #fff;
  font-size: 28px;
`;

const PrimaryButton = styled.button`
  min-height: 42px;
  padding: 0 15px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 8px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: #456985;
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const SecondaryButton = styled.button`
  min-height: 42px;
  padding: 0 15px;
  color: #dce8f3;
  background: #242a30;
  border: 1px solid #4a5661;
  border-radius: 8px;
  font: inherit;
  cursor: pointer;
`;

const CompactButton = styled.button`
  min-height: 32px;
  padding: 0 10px;
  color: #dce8f3;
  background: #242a30;
  border: 1px solid #4a5661;
  border-radius: 7px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid #303943;
  border-radius: 8px;
  background: #17191c;
`;

const CourseTable = styled.table`
  width: 100%;
  border-collapse: collapse;

  th,
  td {
    padding: 12px 14px;
    border-bottom: 1px solid #34383d;
    text-align: left;
  }

  th {
    color: #dce8f3;
    font-weight: 700;
  }

  tr:last-child td {
    border-bottom: 0;
  }
`;

const EmptyState = styled.p`
  margin: 0;
  padding: 18px;
  color: #aab4be;
`;

const FeedHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 28px 0 14px;
`;

const FeedTitle = styled.h2`
  margin: 0;
  color: #fff;
  font-size: 20px;
`;

const PublicList = styled.div`
  display: grid;
  gap: 10px;
`;

const PublicCard = styled.article`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 15px 16px;
  background: #17191c;
  border: 1px solid #303943;
  border-radius: 9px;

  @media (max-width: 600px) {
    align-items: flex-start;
    flex-direction: column;
  }
`;

const PublicInfo = styled.div`
  min-width: 0;
`;

const PublicTitle = styled(Link)`
  color: #fff;
  font-size: 17px;
  font-weight: 700;
  text-decoration: none;

  &:hover {
    color: #9dc5e8;
    text-decoration: underline;
  }
`;

const PublicMeta = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 6px;
  margin: 6px 0 0;
  color: #9aa4af;
  font-size: 13px;
`;

const ErrorText = styled.p`
  margin: 14px 0;
  color: #ff8e8e;
`;

const VisibilityBadge = styled.span<{ $public: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  color: ${({ $public }) => ($public ? "#d4edda" : "#c5cbd1")};
  background: ${({ $public }) => ($public ? "#1e3d2a" : "#242a30")};
  border: 1px solid ${({ $public }) => ($public ? "#3d7a52" : "#4a5661")};
  border-radius: 999px;
  font-size: 12px;
`;

const VisibilityCell = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

const ModalBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10010;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.72);
`;

const Modal = styled.section`
  width: min(980px, 100%);
  max-height: min(90vh, 940px);
  overflow-y: auto;
  padding: 22px;
  color: #e8edf2;
  background: #171b20;
  border: 1px solid #39434c;
  border-radius: 12px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
`;

const ModalHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
`;

const ModalTitle = styled.h2`
  margin: 0;
  color: #fff;
  font-size: 22px;
`;

const CloseButton = styled.button`
  width: 36px;
  height: 36px;
  color: #dce8f3;
  background: #242a30;
  border: 1px solid #4a5661;
  border-radius: 8px;
  font-size: 20px;
  cursor: pointer;
`;

const NameField = styled.label`
  display: grid;
  gap: 7px;
  margin-bottom: 14px;
  color: #dce8f3;
  font-weight: 600;
`;

const TextInput = styled.input`
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  color: #fff;
  background: #101316;
  border: 1px solid #454f59;
  border-radius: 7px;
  font: inherit;
  box-sizing: border-box;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 84px;
  padding: 10px 12px;
  color: #fff;
  background: #101316;
  border: 1px solid #454f59;
  border-radius: 7px;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;

const PublishToggle = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin: 0 0 18px;
  padding: 10px 12px;
  color: #dce8f3;
  background: #18212a;
  border: 1px solid #394a59;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.45;
  cursor: pointer;

  input {
    margin: 2px 0 0;
    accent-color: #1d9bf0;
  }
`;

const CatalogGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 18px;

  @media (max-width: 800px) {
    grid-template-columns: 1fr;
  }
`;

const Catalog = styled.section`
  min-width: 0;
  padding: 12px;
  background: #12161b;
  border: 1px solid #303943;
  border-radius: 9px;
`;

const CatalogTitle = styled.h3`
  margin: 0 0 10px;
  font-size: 15px;
`;

const OptionList = styled.div`
  display: grid;
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
  margin-top: 8px;
`;

const OptionRow = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  color: #e8edf2;
  background: #1b2229;
  border: 1px solid #343d46;
  border-radius: 7px;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: #78a6ce;
  }
`;

const Outline = styled.ol`
  display: grid;
  gap: 8px;
  margin: 0 0 18px;
  padding: 0;
  list-style: none;
`;

const OutlineItem = styled.li`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: #111417;
  border: 1px solid #343d46;
  border-radius: 7px;
`;

const TypeBadge = styled.span`
  flex: 0 0 auto;
  padding: 3px 8px;
  color: #bdd2e5;
  background: #263340;
  border-radius: 999px;
  font-size: 12px;
`;

const ItemTitle = styled.span`
  flex: 1;
  min-width: 0;
`;

const DifficultyMark = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-weight: 800;
  font-size: 13px;
`;

function matchesQuery(title: string, queryText: string) {
  const needle = queryText.trim().toLowerCase();
  if (!needle) return true;
  return title.toLowerCase().includes(needle);
}

export default function Courses() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const user = auth.currentUser;
  const [authReady, setAuthReady] = useState(Boolean(user));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseSearch, setCourseSearch] = useState("");
  const [notes, setNotes] = useState<NoteOption[]>([]);
  const [localProblems, setLocalProblems] = useState<LocalOption[]>([]);
  const [problemLink, setProblemLink] = useState("");
  const [addingProblem, setAddingProblem] = useState(false);
  const [myOpen, setMyOpen] = useState(false);
  const [shareCourse, setShareCourse] = useState<Course | null>(null);
  const [shareEditors, setShareEditors] = useState<SharedEditor[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [publishOnSave, setPublishOnSave] = useState(false);
  const [items, setItems] = useState<CourseItem[]>([]);
  const [noteQuery, setNoteQuery] = useState("");
  const [problemQuery, setProblemQuery] = useState("");
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(() => setAuthReady(true));
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    const loadQuery = async <T,>(label: string, load: () => Promise<T>) => {
      try {
        return await load();
      } catch (loadError) {
        console.error(`Could not load ${label}:`, loadError);
        const reason =
          loadError instanceof Error ? loadError.message : String(loadError);
        throw new Error(`${label}: ${reason}`);
      }
    };
    const load = async () => {
      if (!authReady) return;
      const current = auth.currentUser;
      if (!current) {
        if (active) {
          setLoading(false);
          setCourses([]);
        }
        return;
      }
      setLoading(true);
      setError("");
      setCreateError("");
      try {
        const queryErrors: string[] = [];
        const [publicCourseSnap, ownedCourseSnap, sharedCourseSnap] = await Promise.all([
          loadQuery("public courses", () =>
            getDocs(query(collection(db, "courses"), where("isPublic", "==", true)))
          ).catch((error) => {
            queryErrors.push(error instanceof Error ? error.message : String(error));
            return null;
          }),
          loadQuery("your courses", () =>
            getDocs(query(collection(db, "courses"), where("ownerUID", "==", current.uid)))
          ).catch((error) => {
            queryErrors.push(error instanceof Error ? error.message : String(error));
            return null;
          }),
          loadQuery("courses shared with you", () =>
            getDocs(
              query(
                collection(db, "courses"),
                where("sharedWith", "array-contains", current.uid)
              )
            )
          ).catch((error) => {
            queryErrors.push(error instanceof Error ? error.message : String(error));
            return null;
          }),
        ]);
        const courseDocs = Array.from(
          new Map(
            [
              ...(publicCourseSnap?.docs ?? []),
              ...(ownedCourseSnap?.docs ?? []),
              ...(sharedCourseSnap?.docs ?? []),
            ]
              .map((entry) => [entry.id, entry] as const)
          ).values()
        );
        if (queryErrors.length > 0) {
          setError(Array.from(new Set(queryErrors)).join(" | "));
        }

        const ownerIds = [
          ...new Set(
            courseDocs
              .map((entry) => entry.data().ownerUID)
              .filter((id): id is string => typeof id === "string" && id.length > 0)
          ),
        ];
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

        const nextCourses = courseDocs
          .map((entry) => {
            const data = entry.data();
            const ownerUID = typeof data.ownerUID === "string" ? data.ownerUID : "";
            const storedName = typeof data.ownerName === "string" ? data.ownerName.trim() : "";
            const liveName = nicknames.get(ownerUID) ?? "";
            const ownerName =
              liveName ||
              (storedName && !isNamelessScholarName(storedName) ? storedName : NAMELESS_SCHOLAR);
            if (
              ownerUID === current.uid &&
              liveName &&
              (storedName === "" || isNamelessScholarName(storedName))
            ) {
              void updateDoc(doc(db, "courses", entry.id), { ownerName: liveName });
            }
            return {
              id: entry.id,
              name: typeof data.name === "string" ? data.name : "Untitled course",
              description: typeof data.description === "string" ? data.description : "",
              ownerUID,
              ownerName,
              items: parseCourseItems(data.items),
              createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0,
              isPublic: data.isPublic === true,
              sharedWith: Array.isArray(data.sharedWith)
                ? data.sharedWith.filter((uid): uid is string => typeof uid === "string")
                : [],
              linkAccess: data.linkAccess === true,
              editLinkAccess: data.editLinkAccess === true,
              blockedViewers: Array.isArray(data.blockedViewers)
                ? data.blockedViewers.filter((uid): uid is string => typeof uid === "string")
                : [],
              blockedEditors: Array.isArray(data.blockedEditors)
                ? data.blockedEditors.filter((uid): uid is string => typeof uid === "string")
                : [],
            } satisfies Course;
          })
          .sort((left, right) => right.createdAt - left.createdAt);

        if (!active) return;
        setCourses(nextCourses);
        try {
          const [noteSnap, ownedLocalSnap, sharedLocalSnap] = await Promise.all([
            loadQuery("your notes for the course editor", () =>
              getDocs(query(collection(db, "notebooks"), where("owner", "==", current.uid)))
            ),
            loadQuery("your local problems for the course editor", () =>
              getDocs(
                query(collection(db, "localProblems"), where("ownerId", "==", current.uid))
              )
            ),
            loadQuery("problems other people allow in courses", () =>
              getDocs(
                query(collection(db, "localProblems"), where("allowUseInProblemSets", "==", true))
              )
            ),
          ]);
          if (!active) return;
          setNotes(
            noteSnap.docs
              .map((entry) => ({
                id: entry.id,
                title: typeof entry.data().title === "string" ? entry.data().title : "",
              }))
              .filter((note) => note.title.trim())
              .sort((left, right) => left.title.localeCompare(right.title))
          );
          const localDocs = new Map(
            [...ownedLocalSnap.docs, ...sharedLocalSnap.docs].map((entry) => [entry.id, entry] as const)
          );
          setLocalProblems(
            Array.from(localDocs.values())
              .flatMap((entry) => {
                const data = entry.data();
                if (typeof data.title !== "string" || !data.title.trim()) return [];
                return [
                  {
                    id: entry.id,
                    title: data.title,
                    difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
                    tags: normalizeProblemTags(data.tags),
                  },
                ];
              })
              .sort((left, right) => left.title.localeCompare(right.title))
          );
        } catch (itemLoadError) {
          console.error("Could not load course editor item options:", itemLoadError);
          if (active) {
            setCreateError(
              itemLoadError instanceof Error
                ? itemLoadError.message
                : t("courses.loadError")
            );
          }
        }
      } catch (loadError) {
        console.error(loadError);
        if (active) {
          setError(loadError instanceof Error ? loadError.message : t("courses.loadError"));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [authReady, t]);

  const myCourses = courses.filter((course) => course.ownerUID === user?.uid);
  const courseSearchText = courseSearch.trim().toLocaleLowerCase();
  const matchesCourseSearch = (course: Course) =>
    !courseSearchText ||
    `${course.name} ${course.description} ${course.ownerName}`
      .toLocaleLowerCase()
      .includes(courseSearchText);
  const publicCourses = courses.filter(
    (course) => course.isPublic && matchesCourseSearch(course)
  );
  const sharedCourses = courses.filter(
    (course) =>
      !course.isPublic &&
      course.ownerUID !== user?.uid &&
      course.sharedWith?.includes(user?.uid ?? "") &&
      matchesCourseSearch(course)
  );
  const selectedKeys = useMemo(() => new Set(items.map(courseItemKey)), [items]);
  const matchingNotes = notes.filter((note) => matchesQuery(note.title, noteQuery));
  const matchingProblems = localProblems.filter((problem) =>
    matchesQuery(problem.title, problemQuery)
  );

  const resetEditor = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setItems([]);
    setPublishOnSave(false);
    setNoteQuery("");
    setProblemQuery("");
    setCreateError("");
  };

  const openCreate = () => {
    resetEditor();
    setMyOpen(false);
    setEditorOpen(true);
  };

  const openEdit = (course: Course) => {
    setEditingId(course.id);
    setName(course.name);
    setDescription(course.description);
    setItems(course.items);
    setPublishOnSave(course.isPublic);
    setCreateError("");
    setMyOpen(false);
    setEditorOpen(true);
  };

  const addProblemByLink = async () => {
    let problemId = "";
    try {
      const url = new URL(problemLink.trim(), window.location.origin);
      const match = url.pathname.match(/^\/view-local-problem\/([^/]+)\/?$/);
      problemId = match && url.origin === window.location.origin ? decodeURIComponent(match[1]) : "";
    } catch {
      problemId = "";
    }
    if (!problemId) {
      setCreateError(t("problemSets.invalidLocalLink"));
      return;
    }
    setAddingProblem(true);
    setCreateError("");
    try {
      const snapshot = await getDoc(doc(db, "localProblems", problemId));
      if (!snapshot.exists()) {
        setCreateError(t("problemSets.localProblemNotFound"));
        return;
      }
      const data = snapshot.data();
      if (data.ownerId !== user?.uid && data.allowUseInProblemSets !== true) {
        setCreateError(t("problemSets.localProblemNotShared"));
        return;
      }
      if (typeof data.title !== "string" || !data.title.trim()) {
        setCreateError(t("problemSets.localProblemUnreadable"));
        return;
      }
      addItem({
        type: "local",
        id: snapshot.id,
        title: data.title,
        difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
        tags: normalizeProblemTags(data.tags),
      });
      setProblemLink("");
    } catch (linkError) {
      setCreateError(linkError instanceof Error ? linkError.message : t("problemSets.localProblemUnreadable"));
    } finally {
      setAddingProblem(false);
    }
  };

  const addItem = (item: CourseItem) => {
    const key = courseItemKey(item);
    setItems((current) =>
      current.some((entry) => courseItemKey(entry) === key) ? current : [...current, item]
    );
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    setItems((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const saveCourse = async () => {
    if (!user) {
      setCreateError(t("courses.signIn"));
      return;
    }
    if (!name.trim()) {
      setCreateError(t("courses.needName"));
      return;
    }
    if (items.length === 0) {
      setCreateError(t("courses.needItems"));
      return;
    }

    setSaving(true);
    setCreateError("");
    try {
      const profile = await getUserDocument(user.uid);
      const nickname = profile?.data()?.nickname;
      const ownerName =
        typeof nickname === "string" && nickname.trim()
          ? nickname.trim()
          : user.displayName?.trim() || "GADTAC user";
      const shared = {
        ownerName,
        name: name.trim(),
        description: description.trim().slice(0, 2000),
        items: items.map(serializeCourseItem),
        isPublic: publishOnSave,
      };

      if (editingId) {
        const previousItems =
          courses.find((course) => course.id === editingId)?.items ?? [];
        await syncCourseItemAccess(
          user.uid,
          editingId,
          [...previousItems, ...items],
          shared
        );
        setCourses((current) =>
          current.map((course) =>
            course.id === editingId
              ? {
                  ...course,
                  ...shared,
                  items,
                }
              : course
          )
        );
      } else {
        const createdAt = Date.now();
        const ref = await addDoc(collection(db, "courses"), {
          ownerUID: user.uid,
          ...shared,
          createdAt: serverTimestamp(),
        });
        await syncCourseItemAccess(user.uid, ref.id, items);
        setCourses((current) => [
          {
            id: ref.id,
            ownerUID: user.uid,
            ...shared,
            items,
            createdAt,
            linkAccess: false,
          },
          ...current,
        ]);
      }
      setEditorOpen(false);
      resetEditor();
    } catch (saveError) {
      console.error(saveError);
      setCreateError(
        saveError instanceof Error ? saveError.message : t("courses.saveError")
      );
    } finally {
      setSaving(false);
    }
  };

  const togglePublic = async (course: Course) => {
    if (!user || course.ownerUID !== user.uid || publishingId) return;
    const nextPublic = !course.isPublic;
    setPublishingId(course.id);
    try {
      await syncCourseItemAccess(user.uid, course.id, [], {
        isPublic: nextPublic,
      });
      setCourses((current) =>
        current.map((entry) =>
          entry.id === course.id ? { ...entry, isPublic: nextPublic } : entry
        )
      );
    } catch (publishError) {
      console.error(publishError);
      setError(
        publishError instanceof Error ? publishError.message : t("courses.saveError")
      );
    } finally {
      setPublishingId(null);
    }
  };

  const itemCounts = (course: Course) => {
    const notesCount = course.items.filter((item) => item.type === "note").length;
    const problemsCount = course.items.filter((item) => item.type === "local").length;
    return t("courses.byAuthor", { notes: notesCount, problems: problemsCount });
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Header>
          <PageTitle>{t("courses.title")}</PageTitle>
          <HeaderActions>
            <SecondaryButton type="button" onClick={() => setMyOpen(true)}>
              {t("courses.myCourses")}
            </SecondaryButton>
            <PrimaryButton type="button" onClick={openCreate}>
              {t("courses.make")}
            </PrimaryButton>
          </HeaderActions>
        </Header>

        {error ? <ErrorText>{error}</ErrorText> : null}
        {loading ? (
          <EmptyState>{t("courses.loading")}</EmptyState>
        ) : !user ? (
          <EmptyState>{t("courses.signIn")}</EmptyState>
        ) : (
          <>
            <FeedHeader>
              <FeedTitle>{t("courses.community")}</FeedTitle>
              <TextInput
                type="search"
                aria-label={t("courses.search")}
                placeholder={t("courses.search")}
                value={courseSearch}
                onChange={(event) => setCourseSearch(event.target.value)}
                style={{ width: "min(100%, 360px)" }}
              />
            </FeedHeader>
            {publicCourses.length === 0 ? (
              <TableWrap>
                <EmptyState>
                  {courseSearchText ? t("search.noResults") : t("courses.nonePublic")}
                </EmptyState>
              </TableWrap>
            ) : (
              <PublicList>
                {publicCourses.map((course) => (
                  <PublicCard key={course.id}>
                    <PublicInfo>
                      <PublicTitle to={`/courses/${course.id}`}>{course.name}</PublicTitle>
                      <PublicMeta>
                        <RatedNickname uid={course.ownerUID} name={course.ownerName} />
                        {itemCounts(course)}
                      </PublicMeta>
                    </PublicInfo>
                    <PrimaryButton type="button" onClick={() => navigate(`/courses/${course.id}`)}>
                      {t("courses.open")}
                    </PrimaryButton>
                  </PublicCard>
                ))}
              </PublicList>
            )}
            {sharedCourses.length > 0 && (
              <>
                <FeedHeader>
                  <FeedTitle>{t("courses.sharedWithMe")}</FeedTitle>
                </FeedHeader>
                <PublicList>
                  {sharedCourses.map((course) => (
                    <PublicCard key={course.id}>
                      <PublicInfo>
                        <PublicTitle to={`/courses/${course.id}`}>{course.name}</PublicTitle>
                        <PublicMeta>
                          <RatedNickname uid={course.ownerUID} name={course.ownerName} />
                          {itemCounts(course)}
                        </PublicMeta>
                      </PublicInfo>
                      <PrimaryButton type="button" onClick={() => navigate(`/courses/${course.id}`)}>
                        {t("courses.open")}
                      </PrimaryButton>
                    </PublicCard>
                  ))}
                </PublicList>
              </>
            )}
          </>
        )}
      </Page>

      {myOpen && (
        <ModalBackdrop>
          <Modal aria-labelledby="my-courses-title" aria-modal="true" role="dialog">
            <ModalHeader>
              <ModalTitle id="my-courses-title">{t("courses.myCourses")}</ModalTitle>
              <CloseButton type="button" aria-label="Close" onClick={() => setMyOpen(false)}>
                ×
              </CloseButton>
            </ModalHeader>
            {myCourses.length === 0 ? (
              <EmptyState>{t("courses.noneMine")}</EmptyState>
            ) : (
              <TableWrap>
                <CourseTable>
                  <thead>
                    <tr>
                      <th>{t("courses.name")}</th>
                      <th>{t("courses.items")}</th>
                      <th>{t("courses.visibility")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myCourses.map((course) => (
                      <tr key={course.id}>
                        <td>
                          <Link to={`/courses/${course.id}`}>{course.name}</Link>
                        </td>
                        <td>{course.items.length}</td>
                        <td>
                          <VisibilityCell>
                            <VisibilityBadge $public={course.isPublic}>
                              {course.isPublic
                                ? t("courses.published")
                                : t("courses.private")}
                            </VisibilityBadge>
                            <CompactButton
                              type="button"
                              disabled={publishingId !== null}
                              onClick={() => void togglePublic(course)}
                            >
                              {publishingId === course.id
                                ? "..."
                                : course.isPublic
                                  ? t("courses.unpublish")
                                  : t("courses.publish")}
                            </CompactButton>
                            <CompactButton type="button" onClick={() => openEdit(course)}>
                              {t("courses.edit")}
                            </CompactButton>
                            <CompactButton
                              type="button"
                              onClick={() => {
                                setShareEditors([]);
                                setShareCourse(course);
                                setMyOpen(false);
                              }}
                            >
                              {t("notes.manageEditors")}
                            </CompactButton>
                          </VisibilityCell>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </CourseTable>
              </TableWrap>
            )}
          </Modal>
        </ModalBackdrop>
      )}

      {editorOpen && (
        <ModalBackdrop>
          <Modal aria-labelledby="course-editor-title" aria-modal="true" role="dialog">
            <ModalHeader>
              <ModalTitle id="course-editor-title">
                {editingId ? t("courses.editTitle") : t("courses.createTitle")}
              </ModalTitle>
              <CloseButton
                type="button"
                aria-label="Close"
                onClick={() => {
                  setEditorOpen(false);
                  resetEditor();
                }}
              >
                ×
              </CloseButton>
            </ModalHeader>
            <NameField>
              {t("courses.name")}
              <TextInput
                value={name}
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
              />
            </NameField>
            <NameField>
              {t("courses.description")}
              <TextArea
                value={description}
                maxLength={2000}
                placeholder={t("courses.descriptionPlaceholder")}
                onChange={(event) => setDescription(event.target.value)}
              />
            </NameField>
            <PublishToggle>
              <input
                type="checkbox"
                checked={publishOnSave}
                onChange={(event) => setPublishOnSave(event.target.checked)}
              />
              <span>
                {t("courses.publishOnCreate")}
                <br />
                {t("courses.publishHelp")}
              </span>
            </PublishToggle>

            <CatalogGrid>
              <Catalog>
                <CatalogTitle>{t("courses.notes")}</CatalogTitle>
                <TextInput
                  value={noteQuery}
                  placeholder={t("courses.searchNotes")}
                  onChange={(event) => setNoteQuery(event.target.value)}
                />
                <OptionList>
                  {notes.length === 0 ? (
                    <EmptyState>{t("courses.noNotes")}</EmptyState>
                  ) : matchingNotes.length === 0 ? (
                    <EmptyState>{t("courses.noMatches")}</EmptyState>
                  ) : (
                    matchingNotes.map((note) => (
                      <OptionRow
                        key={note.id}
                        type="button"
                        disabled={selectedKeys.has(courseItemKey({ type: "note", id: note.id }))}
                        onClick={() =>
                          addItem({ type: "note", id: note.id, title: note.title })
                        }
                      >
                        <span>{note.title}</span>
                        <TypeBadge>{t("courses.add")}</TypeBadge>
                      </OptionRow>
                    ))
                  )}
                </OptionList>
              </Catalog>
              <Catalog>
                <CatalogTitle>{t("courses.problems")}</CatalogTitle>
                <TextInput
                  value={problemQuery}
                  placeholder={t("courses.searchProblems")}
                  onChange={(event) => setProblemQuery(event.target.value)}
                />
                <OptionList>
                  {localProblems.length === 0 ? (
                    <EmptyState>{t("courses.noLocal")}</EmptyState>
                  ) : matchingProblems.length === 0 ? (
                    <EmptyState>{t("courses.noMatches")}</EmptyState>
                  ) : (
                    matchingProblems.map((problem) => (
                      <OptionRow
                        key={problem.id}
                        type="button"
                        disabled={selectedKeys.has(
                          courseItemKey({ type: "local", id: problem.id })
                        )}
                        onClick={() =>
                          addItem({
                            type: "local",
                            id: problem.id,
                            title: problem.title,
                            difficulty: problem.difficulty,
                            tags: problem.tags,
                          })
                        }
                      >
                        <span>{problem.title}</span>
                        <TypeBadge>{t("courses.add")}</TypeBadge>
                      </OptionRow>
                    ))
                  )}
                </OptionList>
                <TextInput
                  value={problemLink}
                  placeholder={t("problemSets.localLinkPlaceholder")}
                  onChange={(event) => setProblemLink(event.target.value)}
                  disabled={addingProblem}
                />
                <CompactButton
                  type="button"
                  disabled={addingProblem || !problemLink.trim()}
                  onClick={() => void addProblemByLink()}
                >
                  {t("problemSets.addSharedProblem")}
                </CompactButton>
              </Catalog>
            </CatalogGrid>

            <CatalogTitle>{t("courses.outline")}</CatalogTitle>
            {items.length === 0 ? (
              <EmptyState>{t("courses.emptyItems")}</EmptyState>
            ) : (
              <Outline>
                {items.map((item, index) => (
                  <OutlineItem key={`${courseItemKey(item)}-${index}`}>
                    <TypeBadge>
                      {item.type === "note" ? t("courses.itemNote") : t("courses.itemProblem")}
                    </TypeBadge>
                    <ItemTitle>{item.title}</ItemTitle>
                    {item.type === "local" && item.difficulty && item.difficulty !== "0" ? (
                      <DifficultyMark $color={DIFFICULTY_COLORS[item.difficulty] || "#dce8f3"}>
                        {item.difficulty}
                      </DifficultyMark>
                    ) : null}
                    <CompactButton type="button" onClick={() => moveItem(index, -1)}>
                      {t("courses.moveUp")}
                    </CompactButton>
                    <CompactButton type="button" onClick={() => moveItem(index, 1)}>
                      {t("courses.moveDown")}
                    </CompactButton>
                    <CompactButton
                      type="button"
                      onClick={() =>
                        setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
                      }
                    >
                      {t("courses.remove")}
                    </CompactButton>
                  </OutlineItem>
                ))}
              </Outline>
            )}

            {createError ? <ErrorText>{createError}</ErrorText> : null}
            <PrimaryButton type="button" disabled={saving} onClick={() => void saveCourse()}>
              {saving ? t("common.loading") : t("courses.save")}
            </PrimaryButton>
          </Modal>
        </ModalBackdrop>
      )}
      {shareCourse && (
        <ResourceShareDialog
          collectionName="courses"
          resourceId={shareCourse.id}
          resourceTitle={shareCourse.name}
          resourcePath={`/courses/${encodeURIComponent(shareCourse.id)}`}
          sharedWith={shareCourse.sharedWith ?? []}
          linkAccess={shareCourse.linkAccess === true}
          editors={shareEditors}
          editLinkAccess={shareCourse.editLinkAccess === true}
          blockedViewers={shareCourse.blockedViewers ?? []}
          blockedEditors={shareCourse.blockedEditors ?? []}
          onEditorsChange={setShareEditors}
          onEditLinkAccessChange={(enabled) => {
            setCourses((current) =>
              current.map((course) =>
                course.id === shareCourse.id ? { ...course, editLinkAccess: enabled } : course
              )
            );
            setShareCourse((current) =>
              current?.id === shareCourse.id ? { ...current, editLinkAccess: enabled } : current
            );
          }}
          onBlockedViewersChange={(uids) => {
            setCourses((current) =>
              current.map((course) =>
                course.id === shareCourse.id ? { ...course, blockedViewers: uids } : course
              )
            );
            setShareCourse((current) =>
              current?.id === shareCourse.id ? { ...current, blockedViewers: uids } : current
            );
          }}
          onBlockedEditorsChange={(uids) => {
            setCourses((current) =>
              current.map((course) =>
                course.id === shareCourse.id ? { ...course, blockedEditors: uids } : course
              )
            );
            setShareCourse((current) =>
              current?.id === shareCourse.id ? { ...current, blockedEditors: uids } : current
            );
          }}
          onSharedWithChange={(uids) => {
            setCourses((current) =>
              current.map((course) =>
                course.id === shareCourse.id
                  ? { ...course, sharedWith: uids }
                  : course
              )
            );
            setShareCourse((current) =>
              current?.id === shareCourse.id ? { ...current, sharedWith: uids } : current
            );
          }}
          onLinkAccessChange={(enabled) => {
            setCourses((current) =>
              current.map((course) =>
                course.id === shareCourse.id ? { ...course, linkAccess: enabled } : course
              )
            );
            setShareCourse((current) =>
              current?.id === shareCourse.id
                ? { ...current, linkAccess: enabled }
                : current
            );
          }}
          onClose={() => setShareCourse(null)}
        />
      )}
    </>
  );
}
