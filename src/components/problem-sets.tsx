import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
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
import { DIFFICULTY_COLORS, displayDifficulty } from "../game/difficulty";
import { RatedNickname } from "./rated-nickname";
import ResourceShareDialog from "./resource-share-dialog";
import { claimEditAccess, type SharedEditor } from "../game/edit-share";
import SideMenu from "./sidemenu";

type VoteValue = -1 | 1;

type ProblemSetProblem = {
  source: "gadtac" | "local";
  id: string;
  title: string;
  number?: number;
  tags?: string[];
  difficulty?: string;
};

type ProblemSet = {
  id: string;
  name: string;
  ownerUID: string;
  ownerName: string;
  problems: ProblemSetProblem[];
  createdAt: number;
  upvotes: number;
  downvotes: number;
  currentUserVote: VoteValue | null;
  isPublic: boolean;
  sharedWith?: string[];
  linkAccess?: boolean;
  editLinkAccess?: boolean;
  blockedViewers?: string[];
  blockedEditors?: string[];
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

const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid #303943;
  border-radius: 8px;
  background: #17191c;
`;

const ProblemSetTable = styled.table`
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

const SetNameButton = styled.button`
  padding: 0;
  color: #dce8f3;
  background: transparent;
  border: 0;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    color: #9dc5e8;
    text-decoration: underline;
  }
`;

const EmptyState = styled.p`
  margin: 0;
  padding: 18px;
  color: #aab4be;
`;

const FeedHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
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

const SortControls = styled.div`
  display: flex;
  gap: 6px;
  padding: 3px;
  background: #17191c;
  border: 1px solid #303943;
  border-radius: 8px;
`;

const SortButton = styled.button<{ $active: boolean }>`
  padding: 7px 11px;
  color: ${({ $active }) => ($active ? "#fff" : "#aab4be")};
  background: ${({ $active }) => ($active ? "#35516a" : "transparent")};
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
`;

const PublicSetList = styled.div`
  display: grid;
  gap: 10px;
`;

const PublicSetCard = styled.article`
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

const PublicSetInfo = styled.div`
  min-width: 0;
`;

const PublicSetTitle = styled(SetNameButton)`
  color: #fff;
  font-size: 17px;
  font-weight: 700;
`;

const PublicSetMeta = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 6px;
  margin: 6px 0 0;
  color: #9aa4af;
  font-size: 13px;
`;

const VoteControls = styled.div`
  display: flex;
  flex: 0 0 auto;
  gap: 8px;
`;

const VoteButton = styled.button<{ $active: boolean; $color: string }>`
  min-width: 78px;
  min-height: 36px;
  padding: 0 10px;
  color: ${({ $active }) => ($active ? "#fff" : "#c5cbd1")};
  background: ${({ $active, $color }) => ($active ? $color : "#242a30")};
  border: 1px solid ${({ $active, $color }) => ($active ? $color : "#4a5661")};
  border-radius: 7px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &:hover {
    filter: brightness(1.15);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

const ErrorText = styled.p`
  margin: 14px 0;
  color: #ff8e8e;
`;

const DetailPanel = styled.section`
  margin-top: 20px;
  padding: 18px;
  overflow: visible;
  border: 1px solid #303943;
  border-radius: 8px;
  background: #17191c;
`;

const DetailHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
`;

const DetailTitle = styled.h2`
  margin: 0;
  color: #fff;
  font-size: 20px;
`;

const ProblemList = styled.div`
  display: grid;
  gap: 8px;
  padding-bottom: 8px;
  overflow: visible;
`;

const ProblemEntry = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid #343d46;
  border-radius: 7px;
  background: #111417;
`;

const ProblemTagList = styled.div`
  position: absolute;
  top: calc(100% + 5px);
  left: 8px;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: min(460px, calc(100vw - 32px));
  padding: 7px;
  background: #101923;
  border: 1px solid #43576b;
  border-radius: 8px;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.4);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 140ms ease, visibility 0s linear 350ms;

  ${ProblemEntry}:hover & {
    opacity: 1;
    visibility: visible;
    transition-delay: 450ms;
  }

  @media (hover: none) {
    position: static;
    max-width: 100%;
    margin-top: 6px;
    padding: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
    opacity: 1;
    visibility: visible;
    transition: none;
  }
`;

const ProblemTag = styled.span`
  padding: 3px 7px;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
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

const ProblemLink = styled(Link)`
  min-width: 0;
  flex: 1;
  color: #dce8f3;
  text-decoration: none;

  &:hover {
    color: #9dc5e8;
    text-decoration: underline;
  }
`;

const SourceBadge = styled.span`
  flex: 0 0 auto;
  padding: 3px 8px;
  color: #bdd2e5;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  font-size: 12px;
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
  width: min(900px, 100%);
  max-height: min(90vh, 900px);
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
  margin-bottom: 18px;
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

const CatalogGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 700px) {
    grid-template-columns: 1fr;
  }
`;

const CatalogSection = styled.section`
  min-width: 0;
  padding: 14px;
  border: 1px solid #343d46;
  border-radius: 8px;
  background: #111417;
`;

const CatalogHeading = styled.h3`
  margin: 0 0 10px;
  color: #fff;
  font-size: 16px;
`;

const LinkAddRow = styled.div`
  display: flex;
  align-items: stretch;
  gap: 8px;
  margin-top: 12px;

  @media (max-width: 480px) {
    flex-direction: column;
  }
`;

const CatalogResults = styled.div`
  display: grid;
  gap: 6px;
  max-height: 250px;
  overflow-y: auto;
  margin-top: 10px;
`;

const CatalogProblemButton = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  color: #e8edf2;
  background: ${({ $selected }) => ($selected ? "#263e51" : "#1c2228")};
  border: 1px solid ${({ $selected }) => ($selected ? "#78a6ce" : "#39434c")};
  border-radius: 6px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #2a3946;
  }
`;

const SelectionHint = styled.p`
  margin: 10px 0 0;
  color: #9aa4af;
  font-size: 13px;
`;

const SelectedProblems = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 16px;
`;

const SelectedProblemChip = styled.button`
  padding: 6px 9px;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  cursor: pointer;

  &:hover {
    background: #374b5e;
  }
`;

const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
`;

const SecondaryButton = styled(PrimaryButton)`
  color: #dce8f3;
  background: #242a30;
  border-color: #4a5661;

  &:hover {
    background: #303943;
  }
`;

const CompactButton = styled(SecondaryButton)`
  min-height: 32px;
  padding: 0 10px;
  font-size: 13px;
`;

const VisibilityCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

function serializeSetProblem(problem: ProblemSetProblem): ProblemSetProblem {
  return {
    source: problem.source,
    id: problem.id,
    title: problem.title,
    tags: problem.tags ?? [],
    ...(typeof problem.number === "number" ? { number: problem.number } : {}),
    ...(typeof problem.difficulty === "string" && problem.difficulty
      ? { difficulty: problem.difficulty }
      : {}),
  };
}

function readSetProblems(value: unknown): ProblemSetProblem[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const data = entry as Record<string, unknown>;
    if (
      (data.source !== "gadtac" && data.source !== "local") ||
      typeof data.id !== "string" ||
      typeof data.title !== "string"
    ) {
      return [];
    }

    return [{
      source: data.source,
      id: data.id,
      title: data.title,
      tags: normalizeProblemTags(data.tags),
      ...(typeof data.number === "number" ? { number: data.number } : {}),
      ...(typeof data.difficulty === "string" ? { difficulty: data.difficulty } : {}),
    }];
  });
}

function searchCatalog(problems: ProblemSetProblem[], search: string) {
  const value = search.trim().toLowerCase();
  if (!value) return [];
  return problems
    .filter((problem) =>
      `${problem.number ?? ""} ${problem.title}`.toLowerCase().includes(value)
    )
    .slice(0, 12);
}

function getLocalProblemIdFromLink(value: string): string | null {
  try {
    const url = new URL(value.trim(), window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const match = url.pathname.match(/^\/view-local-problem\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export default function ProblemSets() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [user, setUser] = useState(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [votingSetId, setVotingSetId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [createError, setCreateError] = useState("");
  const [problemSets, setProblemSets] = useState<ProblemSet[]>([]);
  const [shareSet, setShareSet] = useState<ProblemSet | null>(null);
  const [shareEditors, setShareEditors] = useState<SharedEditor[]>([]);
  const [gadtacProblems, setGadtacProblems] = useState<ProblemSetProblem[]>([]);
  const [localProblems, setLocalProblems] = useState<ProblemSetProblem[]>([]);
  const [activeSetId, setActiveSetId] = useState<string | null>(searchParams.get("open"));
  const [createModalOpen, setCreateModalOpen] = useState(searchParams.get("create") === "true");
  const [mySetsModalOpen, setMySetsModalOpen] = useState(false);
  const [sortMode, setSortMode] = useState<"recent" | "popular">("recent");
  const [communitySearch, setCommunitySearch] = useState("");
  const [setName, setSetName] = useState("");
  const [gadtacSearch, setGadtacSearch] = useState("");
  const [localProblemSearch, setLocalProblemSearch] = useState("");
  const [localProblemLink, setLocalProblemLink] = useState("");
  const [addingSharedProblem, setAddingSharedProblem] = useState(false);
  const [selectedProblems, setSelectedProblems] = useState<ProblemSetProblem[]>([]);
  const [publishOnCreate, setPublishOnCreate] = useState(false);
  const [publishingSetId, setPublishingSetId] = useState<string | null>(null);

  useEffect(() => {
    return auth.onAuthStateChanged((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProblemSets([]);
      setLoading(false);
      return;
    }

    let active = true;
    const loadData = async () => {
      setLoading(true);
      setError("");
      try {
        const [publicSetsSnapshot, ownedSetsSnapshot, sharedSetsSnapshot, gadtacSnapshot, localSnapshots, linkedSetSnapshot] =
          await Promise.all([
          getDocs(query(collection(db, "problemSets"), where("isPublic", "==", true))),
          getDocs(query(collection(db, "problemSets"), where("ownerUID", "==", user.uid))),
          getDocs(query(collection(db, "problemSets"), where("sharedWith", "array-contains", user.uid))),
          getDocs(collection(db, "problems")),
          Promise.all([
            getDocs(query(collection(db, "localProblems"), where("ownerId", "==", user.uid))),
            getDocs(query(collection(db, "localProblems"), where("isPublic", "==", true))),
            getDocs(
              query(collection(db, "localProblems"), where("allowUseInProblemSets", "==", true))
            ),
            getDocs(
              query(collection(db, "localProblems"), where("readers", "array-contains", user.uid))
            ),
            getDocs(
              query(
                collection(db, "localProblems"),
                where("courseReaders", "array-contains", user.uid)
              )
            ),
          ]),
          searchParams.get("open")
            ? getDoc(doc(db, "problemSets", searchParams.get("open")!))
            : Promise.resolve(null),
        ]);
        const setDocs = Array.from(
          new Map(
            [
              ...publicSetsSnapshot.docs,
              ...ownedSetsSnapshot.docs,
              ...sharedSetsSnapshot.docs,
              ...(linkedSetSnapshot?.exists() ? [linkedSetSnapshot] : []),
            ]
              .map((setDoc) => [setDoc.id, setDoc] as const)
          ).values()
        );
        if (!active) return;

        const ownerIds = [
          ...new Set(
            setDocs
              .map((setDoc) => setDoc.data().ownerUID)
              .filter((ownerUID): ownerUID is string => typeof ownerUID === "string" && ownerUID.length > 0)
          ),
        ];
        const nicknamesByUid = new Map<string, string>();
        await Promise.all(
          ownerIds.map(async (ownerUID) => {
            const profile = await getUserDocument(ownerUID);
            const nickname = profile?.data()?.nickname;
            if (typeof nickname === "string" && nickname.trim()) {
              nicknamesByUid.set(ownerUID, nickname.trim());
            }
          })
        );

        const sets = setDocs
          .map((setDoc) => {
            const data = setDoc.data();
            const ownerUID = typeof data.ownerUID === "string" ? data.ownerUID : "";
            const storedName = typeof data.ownerName === "string" ? data.ownerName.trim() : "";
            const liveName = nicknamesByUid.get(ownerUID) ?? "";
            const ownerName =
              liveName ||
              (storedName && !isNamelessScholarName(storedName) ? storedName : NAMELESS_SCHOLAR);
            const isPublic =
              data.isPublic === true ||
              (ownerUID === user.uid && !Object.prototype.hasOwnProperty.call(data, "isPublic"));
            const patch: { isPublic?: boolean; ownerName?: string } = {};
            if (ownerUID === user.uid && !Object.prototype.hasOwnProperty.call(data, "isPublic")) {
              patch.isPublic = true;
            }
            if (
              ownerUID === user.uid &&
              liveName &&
              (storedName === "" || isNamelessScholarName(storedName))
            ) {
              patch.ownerName = liveName;
            }
            if (Object.keys(patch).length > 0) {
              void updateDoc(doc(db, "problemSets", setDoc.id), patch);
            }
            return {
              id: setDoc.id,
              name: typeof data.name === "string" ? data.name : "Untitled problem set",
              ownerUID,
              ownerName,
              problems: readSetProblems(data.problems),
              createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0,
              upvotes: typeof data.upvotes === "number" ? data.upvotes : 0,
              downvotes: typeof data.downvotes === "number" ? data.downvotes : 0,
              currentUserVote: null,
              isPublic,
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
            };
          })
          .sort((left, right) => right.createdAt - left.createdAt);

        const setsWithVotes = await Promise.all(sets.map(async (set) => {
          if (set.ownerUID === user.uid || !set.isPublic) return set;
          const voteSnapshot = await getDoc(doc(db, "problemSets", set.id, "votes", user.uid));
          const value = voteSnapshot.data()?.value;
          return {
            ...set,
            currentUserVote: value === 1 || value === -1 ? value : null,
          };
        }));

        if (!active) return;

        const gadtac = gadtacSnapshot.docs.flatMap((problemDoc) => {
          const data = problemDoc.data();
          if (typeof data.name !== "string" || typeof data.number !== "number") return [];
          return [{
            source: "gadtac" as const,
            id: problemDoc.id,
            title: data.name,
            number: data.number,
            tags: normalizeProblemTags(data.tags),
            difficulty: displayDifficulty(data),
          }];
        }).sort((left, right) => (left.number ?? 0) - (right.number ?? 0));

        const localProblemDocs = new Map(
          localSnapshots.flatMap((snapshot) =>
            snapshot.docs.map((problemDoc) => [problemDoc.id, problemDoc] as const)
          )
        );
        const local = Array.from(localProblemDocs.values()).flatMap((problemDoc) => {
          const data = problemDoc.data();
          if (
            typeof data.title !== "string" ||
            (data.ownerId !== user.uid && data.allowUseInProblemSets !== true)
          ) {
            return [];
          }
          return [{
            source: "local" as const,
            id: problemDoc.id,
            title: data.title,
            tags: normalizeProblemTags(data.tags),
            difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
          }];
        }).sort((left, right) => left.title.localeCompare(right.title));

        setProblemSets(setsWithVotes);
        setGadtacProblems(gadtac);
        setLocalProblems(local);
      } catch (loadError) {
        console.error("Error loading problem sets:", loadError);
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load problem sets.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const editToken = searchParams.get("edit");
    const openId = searchParams.get("open");
    if (editToken && openId) {
      void claimEditAccess("problemSets", openId, user.uid, editToken).catch((claimError) => {
        console.error(claimError);
      });
    }
    void loadData();
    return () => {
      active = false;
    };
  }, [authReady, user, searchParams]);

  const closeCreateModal = () => {
    setCreateModalOpen(false);
    setCreateError("");
    setPublishOnCreate(false);
    if (searchParams.has("create")) setSearchParams({}, { replace: true });
  };

  const openCreateModal = () => {
    setMySetsModalOpen(false);
    setCreateError("");
    setCreateModalOpen(true);
  };

  const closeMySetsModal = () => {
    setMySetsModalOpen(false);
    setActiveSetId(null);
  };

  const toggleProblem = (problem: ProblemSetProblem) => {
    const key = `${problem.source}:${problem.id}`;
    setSelectedProblems((current) =>
      current.some((selected) => `${selected.source}:${selected.id}` === key)
        ? current.filter((selected) => `${selected.source}:${selected.id}` !== key)
        : [...current, problem]
    );
  };

  const addLocalProblemByLink = async () => {
    const problemId = getLocalProblemIdFromLink(localProblemLink);
    if (!problemId) {
      setCreateError(t("problemSets.invalidLocalLink"));
      return;
    }

    setAddingSharedProblem(true);
    setCreateError("");
    try {
      const problemSnapshot = await getDoc(doc(db, "localProblems", problemId));
      if (!problemSnapshot.exists()) {
        setCreateError(t("problemSets.localProblemNotFound"));
        return;
      }

      const data = problemSnapshot.data();
      if (data.ownerId !== user?.uid && data.allowUseInProblemSets !== true) {
        setCreateError(t("problemSets.localProblemNotShared"));
        return;
      }
      if (typeof data.title !== "string" || !data.title.trim()) {
        setCreateError(t("problemSets.localProblemUnreadable"));
        return;
      }

      const sharedProblem: ProblemSetProblem = {
        source: "local",
        id: problemSnapshot.id,
        title: data.title,
        tags: normalizeProblemTags(data.tags),
        difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
      };
      setSelectedProblems((current) =>
        current.some(
          (problem) =>
            problem.source === sharedProblem.source && problem.id === sharedProblem.id
        )
          ? current
          : [...current, sharedProblem]
      );
      setLocalProblemLink("");
    } catch (linkError) {
      console.error("Error adding a local problem by link:", linkError);
      setCreateError(
        linkError instanceof Error ? linkError.message : t("problemSets.localProblemUnreadable")
      );
    } finally {
      setAddingSharedProblem(false);
    }
  };

  const saveProblemSet = async () => {
    if (!user) {
      setCreateError("Sign in to create a problem set.");
      return;
    }
    if (!setName.trim()) {
      setCreateError("Enter a name for this problem set.");
      return;
    }
    if (selectedProblems.length === 0) {
      setCreateError("Add at least one GADTAC or local problem.");
      return;
    }

    setSaving(true);
    setCreateError("");
    try {
      const name = setName.trim();
      const profile = await getUserDocument(user.uid);
      const nickname = profile?.data()?.nickname;
      const ownerName =
        typeof nickname === "string" && nickname.trim()
          ? nickname.trim()
          : user.displayName?.trim() || "GADTAC user";
      const createdAt = Date.now();
      const problems = selectedProblems.map(serializeSetProblem);
      const setRef = await addDoc(collection(db, "problemSets"), {
        ownerUID: user.uid,
        ownerName,
        name,
        problems,
        createdAt: serverTimestamp(),
        upvotes: 0,
        downvotes: 0,
        isPublic: publishOnCreate,
      });
      setProblemSets((current) => [
        {
          id: setRef.id,
          name,
          ownerUID: user.uid,
          ownerName,
          problems,
          createdAt,
          upvotes: 0,
          downvotes: 0,
          currentUserVote: null,
          isPublic: publishOnCreate,
          sharedWith: [],
          linkAccess: false,
        },
        ...current,
      ]);
      setActiveSetId(setRef.id);
      setMySetsModalOpen(true);
      setSetName("");
      setGadtacSearch("");
      setSelectedProblems([]);
      setPublishOnCreate(false);
      closeCreateModal();
    } catch (saveError) {
      console.error("Error creating problem set:", saveError);
      setCreateError(saveError instanceof Error ? saveError.message : "Could not create problem set.");
    } finally {
      setSaving(false);
    }
  };

  const castVote = async (set: ProblemSet, vote: VoteValue) => {
    if (!user || set.ownerUID === user.uid || !set.isPublic || votingSetId) return;

    setVotingSetId(set.id);
    setError("");
    try {
      const setRef = doc(db, "problemSets", set.id);
      const voteRef = doc(db, "problemSets", set.id, "votes", user.uid);
      const updatedVote = await runTransaction(db, async (transaction) => {
        const [snapshot, voteSnapshot] = await Promise.all([
          transaction.get(setRef),
          transaction.get(voteRef),
        ]);
        if (!snapshot.exists()) throw new Error("This problem set no longer exists.");

        const data = snapshot.data();
        if (data.ownerUID === user.uid) {
          throw new Error("You cannot vote on your own problem set.");
        }

        const storedVote = voteSnapshot.data()?.value;
        if (voteSnapshot.exists() && storedVote !== 1 && storedVote !== -1) {
          throw new Error("Your saved vote is invalid.");
        }
        const previousVote = voteSnapshot.exists() ? storedVote : 0;
        const nextVote = previousVote === vote ? 0 : vote;

        const upvotes = (typeof data.upvotes === "number" ? data.upvotes : 0)
          + (nextVote === 1 ? 1 : 0)
          - (previousVote === 1 ? 1 : 0);
        const downvotes = (typeof data.downvotes === "number" ? data.downvotes : 0)
          + (nextVote === -1 ? 1 : 0)
          - (previousVote === -1 ? 1 : 0);

        if (nextVote === 0) transaction.delete(voteRef);
        else transaction.set(voteRef, { value: nextVote });
        transaction.update(setRef, { upvotes, downvotes });
        return {
          currentUserVote: nextVote === 0 ? null : nextVote,
          upvotes,
          downvotes,
        };
      });

      setProblemSets((current) => current.map((item) =>
        item.id === set.id ? { ...item, ...updatedVote } : item
      ));
    } catch (voteError) {
      console.error("Error voting on problem set:", voteError);
      const message = voteError instanceof Error ? voteError.message : "";
      setError(
        /permission|insufficient/i.test(message)
          ? t("problemSets.voteDenied")
          : message || "Could not record your vote."
      );
    } finally {
      setVotingSetId(null);
    }
  };

  const toggleSetPublic = async (set: ProblemSet) => {
    if (!user || set.ownerUID !== user.uid || publishingSetId) return;
    const nextPublic = !set.isPublic;
    setPublishingSetId(set.id);
    try {
      await updateDoc(doc(db, "problemSets", set.id), { isPublic: nextPublic });
      setProblemSets((current) =>
        current.map((item) => (item.id === set.id ? { ...item, isPublic: nextPublic } : item))
      );
    } catch (publishError) {
      console.error("Error updating problem set visibility:", publishError);
      setError(
        publishError instanceof Error
          ? publishError.message
          : "Could not update problem set visibility."
      );
    } finally {
      setPublishingSetId(null);
    }
  };

  const catalogMeta = useMemo(() => {
    const map = new Map<string, ProblemSetProblem>();
    for (const problem of [...gadtacProblems, ...localProblems]) {
      map.set(`${problem.source}:${problem.id}`, problem);
    }
    return map;
  }, [gadtacProblems, localProblems]);

  const activeSet = problemSets.find((set) => set.id === activeSetId);
  const myProblemSets = problemSets.filter((set) => set.ownerUID === user?.uid);
  const communitySearchText = communitySearch.trim().toLocaleLowerCase();
  const matchesCommunitySearch = (set: ProblemSet) =>
    !communitySearchText ||
    `${set.name} ${set.ownerName} ${set.problems.map((problem) => problem.title).join(" ")}`
      .toLocaleLowerCase()
      .includes(communitySearchText);
  const sharedProblemSets = problemSets.filter(
    (set) =>
      !set.isPublic &&
      set.ownerUID !== user?.uid &&
      set.sharedWith?.includes(user?.uid ?? "") &&
      matchesCommunitySearch(set)
  );
  const publicProblemSets = problemSets
    .filter((set) => set.isPublic && matchesCommunitySearch(set))
    .sort((left, right) => sortMode === "recent"
      ? right.createdAt - left.createdAt
      : (right.upvotes - right.downvotes) - (left.upvotes - left.downvotes)
        || right.createdAt - left.createdAt
    );
  const selectedMySet = myProblemSets.find((set) => set.id === activeSetId);
  const matchingGadtacProblems = searchCatalog(gadtacProblems, gadtacSearch);
  const matchingLocalProblems = searchCatalog(localProblems, localProblemSearch);

  const renderSetProblems = (set: ProblemSet) => (
    <>
      {set.problems.length > 0 ? (
        <ProblemList>
          {set.problems.map((problem) => {
            const catalog = catalogMeta.get(`${problem.source}:${problem.id}`);
            const tags =
              problem.tags && problem.tags.length > 0
                ? problem.tags
                : catalog?.tags ?? [];
            const difficulty = problem.difficulty || catalog?.difficulty;
            const path =
              problem.source === "local"
                ? `/view-local-problem/${encodeURIComponent(problem.id)}`
                : typeof problem.number === "number"
                  ? `/problems/${problem.number}`
                  : null;
            const label =
              problem.source === "gadtac" && typeof problem.number === "number"
                ? `${problem.number}. ${problem.title}`
                : problem.title;
            return (
              <ProblemEntry key={`${problem.source}:${problem.id}`}>
                {path ? <ProblemLink to={path}>{label}</ProblemLink> : <span>{label}</span>}
                <SourceBadge>{problem.source === "gadtac" ? "GADTAC" : "Local"}</SourceBadge>
                {difficulty && difficulty !== "0" && (
                  <SourceBadge style={{ color: DIFFICULTY_COLORS[difficulty] || "#dce8f3" }}>
                    {difficulty}
                  </SourceBadge>
                )}
                <ProblemTagList aria-label={t("playground.tags")}>
                  {tags.length > 0 ? (
                    tags.map((tag, index) => (
                      <ProblemTag key={`${tag}-${index}`}>{tag}</ProblemTag>
                    ))
                  ) : (
                    <ProblemTag>{t("problemSets.noTags")}</ProblemTag>
                  )}
                </ProblemTagList>
              </ProblemEntry>
            );
          })}
        </ProblemList>
      ) : (
        <EmptyState>{t("problemSets.noProblems")}</EmptyState>
      )}
    </>
  );

  return (
    <>
      <SideMenu />
      <Page>
        <Header>
          <PageTitle>{t("problemSets.title")}</PageTitle>
          <HeaderActions>
            <SecondaryButton
              type="button"
              onClick={() => {
                setActiveSetId(null);
                setMySetsModalOpen(true);
              }}
            >
              {t("problemSets.mySets")}
            </SecondaryButton>
            <PrimaryButton type="button" onClick={openCreateModal}>
              {t("problemSets.make")}
            </PrimaryButton>
          </HeaderActions>
        </Header>

        {error && <ErrorText>{error}</ErrorText>}
        {loading ? (
          <EmptyState>{t("problemSets.loading")}</EmptyState>
        ) : !user ? (
          <EmptyState>{t("problemSets.signIn")}</EmptyState>
        ) : (
          <>
            <FeedHeader>
              <FeedTitle>{t("problemSets.community")}</FeedTitle>
              <TextInput
                type="search"
                aria-label={t("problemSets.searchSets")}
                placeholder={t("problemSets.searchSets")}
                value={communitySearch}
                onChange={(event) => setCommunitySearch(event.target.value)}
                style={{ width: "min(100%, 320px)" }}
              />
              <SortControls aria-label="Sort problem sets">
                <SortButton
                  type="button"
                  $active={sortMode === "recent"}
                  aria-pressed={sortMode === "recent"}
                  onClick={() => setSortMode("recent")}
                >
                  {t("problemSets.recent")}
                </SortButton>
                <SortButton
                  type="button"
                  $active={sortMode === "popular"}
                  aria-pressed={sortMode === "popular"}
                  onClick={() => setSortMode("popular")}
                >
                  {t("problemSets.popular")}
                </SortButton>
              </SortControls>
            </FeedHeader>

            {publicProblemSets.length === 0 ? (
              <TableWrap>
                <EmptyState>
                  {communitySearchText ? t("search.noResults") : t("problemSets.nonePublic")}
                </EmptyState>
              </TableWrap>
            ) : (
              <PublicSetList>
                {publicProblemSets.map((set) => (
                  <PublicSetCard key={set.id}>
                    <PublicSetInfo>
                      <PublicSetTitle
                        type="button"
                        aria-expanded={activeSetId === set.id}
                        onClick={() => setActiveSetId((current) => current === set.id ? null : set.id)}
                      >
                        {set.name}
                      </PublicSetTitle>
                      <PublicSetMeta>
                        <RatedNickname uid={set.ownerUID} name={set.ownerName} />
                        {t("problemSets.byAuthor", {
                          count: set.problems.length,
                          plural: set.problems.length === 1 ? "" : "s",
                        })}
                      </PublicSetMeta>
                    </PublicSetInfo>
                    <VoteControls>
                      <VoteButton
                        type="button"
                        $active={set.currentUserVote === 1}
                        $color="#28764a"
                        aria-label={`${t("problemSets.upvote")} ${set.name}`}
                        aria-pressed={set.currentUserVote === 1}
                        disabled={set.ownerUID === user.uid || votingSetId !== null}
                        onClick={() => void castVote(set, 1)}
                      >
                        {t("problemSets.upvote")} · {set.upvotes}
                      </VoteButton>
                      <VoteButton
                        type="button"
                        $active={set.currentUserVote === -1}
                        $color="#8c3d42"
                        aria-label={`${t("problemSets.downvote")} ${set.name}`}
                        aria-pressed={set.currentUserVote === -1}
                        disabled={set.ownerUID === user.uid || votingSetId !== null}
                        onClick={() => void castVote(set, -1)}
                      >
                        {t("problemSets.downvote")} · {set.downvotes}
                      </VoteButton>
                    </VoteControls>
                  </PublicSetCard>
                ))}
              </PublicSetList>
            )}
            {sharedProblemSets.length > 0 && (
              <>
                <FeedHeader>
                  <FeedTitle>{t("problemSets.sharedWithMe")}</FeedTitle>
                </FeedHeader>
                <PublicSetList>
                  {sharedProblemSets.map((set) => (
                    <PublicSetCard key={set.id}>
                      <PublicSetInfo>
                        <PublicSetTitle
                          type="button"
                          aria-expanded={activeSetId === set.id}
                          onClick={() => setActiveSetId((current) => current === set.id ? null : set.id)}
                        >
                          {set.name}
                        </PublicSetTitle>
                        <PublicSetMeta>
                          <RatedNickname uid={set.ownerUID} name={set.ownerName} />
                          {t("problemSets.byAuthor", {
                            count: set.problems.length,
                            plural: set.problems.length === 1 ? "" : "s",
                          })}
                        </PublicSetMeta>
                      </PublicSetInfo>
                    </PublicSetCard>
                  ))}
                </PublicSetList>
              </>
            )}
          </>
        )}

        {activeSet &&
          (activeSet.isPublic ||
            activeSet.linkAccess ||
            activeSet.ownerUID === user?.uid ||
            activeSet.sharedWith?.includes(user?.uid ?? "")) &&
          !mySetsModalOpen && (
          <DetailPanel>
            <DetailHeader>
              <DetailTitle>{activeSet.name}</DetailTitle>
            </DetailHeader>
            {renderSetProblems(activeSet)}
          </DetailPanel>
        )}
      </Page>

      {mySetsModalOpen && (
        <ModalBackdrop>
          <Modal aria-labelledby="my-problem-sets-title" aria-modal="true" role="dialog">
            <ModalHeader>
              <ModalTitle id="my-problem-sets-title">{t("problemSets.mySets")}</ModalTitle>
              <CloseButton type="button" aria-label="Close" onClick={closeMySetsModal}>
                ×
              </CloseButton>
            </ModalHeader>
            {myProblemSets.length === 0 ? (
              <EmptyState>{t("problemSets.noneMine")}</EmptyState>
            ) : (
              <TableWrap>
                <ProblemSetTable>
                  <thead>
                    <tr>
                      <th>{t("problemSets.name")}</th>
                      <th>{t("problemSets.problems")}</th>
                      <th>{t("problemSets.visibility")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myProblemSets.map((set) => (
                      <tr key={set.id}>
                        <td>
                          <SetNameButton
                            type="button"
                            aria-expanded={activeSetId === set.id}
                            onClick={() => setActiveSetId((current) => current === set.id ? null : set.id)}
                          >
                            {set.name}
                          </SetNameButton>
                        </td>
                        <td>{set.problems.length}</td>
                        <td>
                          <VisibilityCell>
                            <VisibilityBadge $public={set.isPublic}>
                              {set.isPublic ? t("problemSets.published") : t("problemSets.private")}
                            </VisibilityBadge>
                            <CompactButton
                              type="button"
                              disabled={publishingSetId !== null}
                              onClick={() => void toggleSetPublic(set)}
                            >
                              {publishingSetId === set.id
                                ? "..."
                                : set.isPublic
                                  ? t("problemSets.unpublish")
                                  : t("problemSets.publish")}
                            </CompactButton>
                          </VisibilityCell>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ProblemSetTable>
              </TableWrap>
            )}
            {selectedMySet && (
              <DetailPanel>
                <DetailHeader>
                  <DetailTitle>{selectedMySet.name}</DetailTitle>
                  <VisibilityCell>
                    <VisibilityBadge $public={selectedMySet.isPublic}>
                      {selectedMySet.isPublic
                        ? t("problemSets.published")
                        : t("problemSets.private")}
                    </VisibilityBadge>
                    <CompactButton
                      type="button"
                      disabled={publishingSetId !== null}
                      onClick={() => void toggleSetPublic(selectedMySet)}
                    >
                      {publishingSetId === selectedMySet.id
                        ? "..."
                        : selectedMySet.isPublic
                          ? t("problemSets.unpublish")
                          : t("problemSets.publish")}
                    </CompactButton>
                    <CompactButton
                          type="button"
                          onClick={() => {
                            setShareEditors([]);
                            setShareSet(selectedMySet);
                            setMySetsModalOpen(false);
                          }}
                    >
                          {t("notes.manageEditors")}
                    </CompactButton>
                  </VisibilityCell>
                </DetailHeader>
                {renderSetProblems(selectedMySet)}
              </DetailPanel>
            )}
            <ModalFooter>
              <PrimaryButton type="button" onClick={openCreateModal}>
                {t("problemSets.make")}
              </PrimaryButton>
            </ModalFooter>
          </Modal>
        </ModalBackdrop>
      )}

      {createModalOpen && (
        <ModalBackdrop>
          <Modal aria-labelledby="create-problem-set-title" aria-modal="true" role="dialog">
            <ModalHeader>
              <ModalTitle id="create-problem-set-title">{t("problemSets.createTitle")}</ModalTitle>
              <CloseButton type="button" aria-label="Close" onClick={closeCreateModal}>
                ×
              </CloseButton>
            </ModalHeader>

            <NameField>
              {t("problemSets.name")}
              <TextInput
                value={setName}
                onChange={(event) => setSetName(event.target.value)}
                placeholder="e.g. Algebra practice"
                maxLength={100}
              />
            </NameField>
            <PublishToggle>
              <input
                type="checkbox"
                checked={publishOnCreate}
                onChange={(event) => setPublishOnCreate(event.target.checked)}
              />
              <span>
                {t("problemSets.publishOnCreate")}
                <br />
                {t("problemSets.publishHelp")}
              </span>
            </PublishToggle>

            <CatalogGrid>
              <CatalogSection>
                <CatalogHeading>{t("problemSets.gadtac")}</CatalogHeading>
                <TextInput
                  type="search"
                  aria-label={t("problemSets.search")}
                  placeholder={t("problemSets.search")}
                  value={gadtacSearch}
                  onChange={(event) => setGadtacSearch(event.target.value)}
                />
                <CatalogResults>
                  {matchingGadtacProblems.map((problem) => {
                    const selected = selectedProblems.some(
                      (item) => item.source === problem.source && item.id === problem.id
                    );
                    return (
                      <CatalogProblemButton
                        key={problem.id}
                        type="button"
                        $selected={selected}
                        aria-pressed={selected}
                        onClick={() => toggleProblem(problem)}
                      >
                        <span>{problem.number}. {problem.title}</span>
                        <span>{selected ? "Added" : "Add"}</span>
                      </CatalogProblemButton>
                    );
                  })}
                  {gadtacSearch.trim() && matchingGadtacProblems.length === 0 && (
                    <SelectionHint>{t("problemSets.noGadtacResults")}</SelectionHint>
                  )}
                </CatalogResults>
              </CatalogSection>

              <CatalogSection>
                <CatalogHeading>{t("problemSets.local")}</CatalogHeading>
                <TextInput
                  type="search"
                  aria-label={t("problemSets.searchLocal")}
                  placeholder={t("problemSets.searchLocal")}
                  value={localProblemSearch}
                  onChange={(event) => setLocalProblemSearch(event.target.value)}
                />
                <CatalogResults>
                  {matchingLocalProblems.map((problem) => {
                    const selected = selectedProblems.some(
                      (item) => item.source === problem.source && item.id === problem.id
                    );
                    return (
                      <CatalogProblemButton
                        key={problem.id}
                        type="button"
                        $selected={selected}
                        aria-pressed={selected}
                        onClick={() => toggleProblem(problem)}
                      >
                        <span>{problem.title}</span>
                        <span>{selected ? "Added" : "Add"}</span>
                      </CatalogProblemButton>
                    );
                  })}
                  {matchingLocalProblems.length === 0 && (
                    <SelectionHint>{t("problemSets.noLocal")}</SelectionHint>
                  )}
                </CatalogResults>
                <CatalogHeading>{t("problemSets.addByLink")}</CatalogHeading>
                <LinkAddRow>
                  <TextInput
                    type="url"
                    aria-label={t("problemSets.localLinkPlaceholder")}
                    placeholder={t("problemSets.localLinkPlaceholder")}
                    value={localProblemLink}
                    onChange={(event) => setLocalProblemLink(event.target.value)}
                    disabled={addingSharedProblem}
                  />
                  <PrimaryButton
                    type="button"
                    onClick={() => void addLocalProblemByLink()}
                    disabled={addingSharedProblem || !localProblemLink.trim()}
                  >
                    {t("problemSets.addSharedProblem")}
                  </PrimaryButton>
                </LinkAddRow>
              </CatalogSection>
            </CatalogGrid>

            <SelectionHint>
              {selectedProblems.length} problem{selectedProblems.length === 1 ? "" : "s"} added
            </SelectionHint>
            {selectedProblems.length > 0 && (
              <SelectedProblems aria-label="Selected problems">
                {selectedProblems.map((problem) => (
                  <SelectedProblemChip
                    key={`${problem.source}:${problem.id}`}
                    type="button"
                    aria-label={`Remove ${problem.title}`}
                    onClick={() => toggleProblem(problem)}
                  >
                    {problem.source === "gadtac" && problem.number ? `${problem.number}. ` : ""}
                    {problem.title} ×
                  </SelectedProblemChip>
                ))}
              </SelectedProblems>
            )}
            {createError && <ErrorText>{createError}</ErrorText>}
            <ModalFooter>
              <SecondaryButton type="button" onClick={closeCreateModal} disabled={saving}>
                Cancel
              </SecondaryButton>
              <PrimaryButton
                type="button"
                onClick={saveProblemSet}
                disabled={saving || addingSharedProblem}
              >
                {saving ? t("common.loading") : t("problemSets.createTitle")}
              </PrimaryButton>
            </ModalFooter>
          </Modal>
        </ModalBackdrop>
      )}
      {shareSet && (
        <ResourceShareDialog
          collectionName="problemSets"
          resourceId={shareSet.id}
          resourceTitle={shareSet.name}
          resourcePath={`/problem-sets?open=${encodeURIComponent(shareSet.id)}`}
          sharedWith={shareSet.sharedWith ?? []}
          linkAccess={shareSet.linkAccess === true}
          editors={shareEditors}
          editLinkAccess={shareSet.editLinkAccess === true}
          blockedViewers={shareSet.blockedViewers ?? []}
          blockedEditors={shareSet.blockedEditors ?? []}
          onEditorsChange={setShareEditors}
          onEditLinkAccessChange={(enabled) => {
            setProblemSets((current) =>
              current.map((set) =>
                set.id === shareSet.id ? { ...set, editLinkAccess: enabled } : set
              )
            );
            setShareSet((current) =>
              current?.id === shareSet.id ? { ...current, editLinkAccess: enabled } : current
            );
          }}
          onBlockedViewersChange={(uids) => {
            setProblemSets((current) =>
              current.map((set) =>
                set.id === shareSet.id ? { ...set, blockedViewers: uids } : set
              )
            );
            setShareSet((current) =>
              current?.id === shareSet.id ? { ...current, blockedViewers: uids } : current
            );
          }}
          onBlockedEditorsChange={(uids) => {
            setProblemSets((current) =>
              current.map((set) =>
                set.id === shareSet.id ? { ...set, blockedEditors: uids } : set
              )
            );
            setShareSet((current) =>
              current?.id === shareSet.id ? { ...current, blockedEditors: uids } : current
            );
          }}
          onSharedWithChange={(uids) => {
            setProblemSets((current) =>
              current.map((set) =>
                set.id === shareSet.id ? { ...set, sharedWith: uids } : set
              )
            );
            setShareSet((current) =>
              current?.id === shareSet.id ? { ...current, sharedWith: uids } : current
            );
          }}
          onLinkAccessChange={(enabled) => {
            setProblemSets((current) =>
              current.map((set) =>
                set.id === shareSet.id ? { ...set, linkAccess: enabled } : set
              )
            );
            setShareSet((current) =>
              current?.id === shareSet.id
                ? { ...current, linkAccess: enabled }
                : current
            );
          }}
          onClose={() => setShareSet(null)}
        />
      )}
    </>
  );
}
