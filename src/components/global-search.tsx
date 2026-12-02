import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import {
  collection,
  endAt,
  getDocs,
  limit,
  orderBy,
  query,
  startAt,
  where,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { useLanguage } from "../language";

type SearchKind =
  | "person"
  | "problem"
  | "problemSet"
  | "course"
  | "localProblem"
  | "gamma";

type SearchEntry = {
  key: string;
  kind: SearchKind;
  title: string;
  detail?: string;
  path: string;
  searchText: string;
};

type SearchCatalog = {
  problems: SearchEntry[];
  problemSets: SearchEntry[];
  courses: SearchEntry[];
  localProblems: SearchEntry[];
  gammas: SearchEntry[];
};

const SearchArea = styled.div<{ $compact: boolean }>`
  grid-column: 2;
  position: relative;
  z-index: 2;
  justify-self: center;
  width: min(100%, 360px);
  min-width: 130px;

  @media (max-width: 700px) {
    width: min(100%, 280px);
  }

  ${({ $compact }) =>
    $compact
      ? `
    position: relative;
    width: auto;
    min-width: 0;
    justify-self: center;
  `
      : ""}
`;

const SearchField = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  height: 38px;
  border: 1px solid #3d4a2c;
  border-radius: 7px;
  background:
    linear-gradient(180deg, rgba(255, 213, 106, 0.07), transparent 42%),
    #10160f;
  box-shadow:
    inset 0 1px 0 rgba(255, 213, 106, 0.12),
    inset 0 -8px 12px rgba(0, 0, 0, 0.35);

  &:focus-within {
    border-color: #8d7541;
    box-shadow:
      0 0 0 2px rgba(255, 213, 106, 0.14),
      inset 0 1px 0 rgba(255, 213, 106, 0.12),
      inset 0 -8px 12px rgba(0, 0, 0, 0.35);
  }
`;

const SearchGlyph = styled.svg<{ $inField?: boolean }>`
  position: ${({ $inField }) => ($inField ? "absolute" : "static")};
  left: ${({ $inField }) => ($inField ? "12px" : "auto")};
  width: 16px;
  height: 16px;
  color: #b7c48a;
  pointer-events: none;
`;

const SearchInput = styled.input`
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 0 12px 0 36px;
  border: 0;
  outline: 0;
  background: transparent;
  color: #fff;
  font: 14px system-ui, sans-serif;

  &::placeholder {
    color: #ffd56a;
    opacity: 1;
    font-family: "B612 Mono", "IBM Plex Mono", "ui-monospace", monospace;
    font-size: 16px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.14em;
    text-align: center;
    text-shadow: 0 0 10px rgba(255, 196, 70, 0.35);
  }

  @media (max-width: 700px) {
    &::placeholder {
      font-size: 12px;
      letter-spacing: 0.08em;
    }
  }
`;

const MobileSearchButton = styled.button`
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid #3d4a2c;
  border-radius: 7px;
  background: #10160f;
  color: #ffd56a;
  cursor: pointer;

  &:hover {
    background: #1b2418;
  }
`;

const MobileSearchPanel = styled.div`
  position: fixed;
  top: 68px;
  left: 12px;
  right: 12px;
  z-index: 10002;
  padding: 10px;
  border: 1px solid #3a4a59;
  border-radius: 10px;
  background: #101820;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
`;

const MobileSearchHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  ${SearchField} {
    flex: 1;
  }
`;

const CloseSearchButton = styled.button`
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid #3a4a59;
  border-radius: 7px;
  background: #1e2933;
  color: #dce5ee;
  font-size: 22px;
  cursor: pointer;
`;

const ResultsPanel = styled.div<{ $mobile?: boolean }>`
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 10002;
  width: 100%;
  max-height: min(68vh, 560px);
  overflow: auto;
  padding: 6px;
  border: 1px solid #3a4a59;
  border-radius: 10px;
  background: #101820;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);

  ${({ $mobile }) =>
    $mobile
      ? `
    position: static;
    width: 100%;
    max-height: calc(100dvh - 145px);
    margin-top: 10px;
  `
      : ""}
`;

const ResultGroup = styled.section`
  & + & {
    margin-top: 5px;
    padding-top: 5px;
    border-top: 1px solid #263747;
  }
`;

const ResultGroupTitle = styled.h2`
  margin: 0;
  padding: 7px 10px 5px;
  color: #9eb4c6;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const ResultButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 9px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #f2f6f9;
  text-align: left;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    outline: none;
    background: #263747;
  }
`;

const ResultTitle = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ResultDetail = styled.span`
  flex: 0 0 auto;
  overflow: hidden;
  color: #91a7b9;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SearchStatus = styled.div`
  padding: 14px 12px;
  color: #b8c5d0;
  font-size: 13px;
  text-align: center;
`;

const MAX_RESULTS_PER_GROUP = 5;

const readString = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

function makeSearchCatalog(
  problemDocs: QuerySnapshot<DocumentData>,
  problemSetDocs: QuerySnapshot<DocumentData>,
  courseDocs: QuerySnapshot<DocumentData>,
  localProblemDocs: QuerySnapshot<DocumentData>[],
  gammaDocs: QuerySnapshot<DocumentData>,
  userId: string | null
): SearchCatalog {
  const problems = problemDocs.docs.flatMap((entry) => {
    const data = entry.data();
    const name = readString(data.name);
    const number =
      typeof data.number === "number" || typeof data.number === "string"
        ? String(data.number).trim()
        : "";
      if (!number) return [];

    return [{
      key: `problem-${entry.id}`,
      kind: "problem" as const,
      title: name || `#${number}`,
      detail: number ? `#${number}` : undefined,
      path: `/problems/${encodeURIComponent(number)}`,
      searchText: `${name} ${number}`.toLocaleLowerCase(),
    }];
  });

  const problemSets = problemSetDocs.docs.flatMap((entry) => {
    const data = entry.data();
    const name = readString(data.name);
    if (data.isPublic !== true || !name) return [];
    const ownerName = readString(data.ownerName);

    return [{
      key: `problem-set-${entry.id}`,
      kind: "problemSet" as const,
      title: name,
      detail: ownerName || undefined,
      path: `/problem-sets?open=${encodeURIComponent(entry.id)}`,
      searchText: `${name} ${ownerName}`.toLocaleLowerCase(),
    }];
  });

  const courses = courseDocs.docs.flatMap((entry) => {
    const data = entry.data();
    const name = readString(data.name);
    if (data.isPublic !== true || !name) return [];
    const ownerName = readString(data.ownerName);
    const description = readString(data.description);

    return [{
      key: `course-${entry.id}`,
      kind: "course" as const,
      title: name,
      detail: ownerName || undefined,
      path: `/courses/${encodeURIComponent(entry.id)}`,
      searchText: `${name} ${ownerName} ${description}`.toLocaleLowerCase(),
    }];
  });

  const uniqueLocalProblemDocs = new Map(
    localProblemDocs.flatMap((snapshot) =>
      snapshot.docs.map((entry) => [entry.id, entry] as const)
    )
  );
  const localProblems = Array.from(uniqueLocalProblemDocs.values()).flatMap((entry) => {
    const data = entry.data();
    const title = readString(data.title);
    const readers = Array.isArray(data.readers) ? data.readers : [];
    const courseReaders = Array.isArray(data.courseReaders) ? data.courseReaders : [];
    if (
      !title ||
      (data.isPublic !== true &&
        data.ownerId !== userId &&
        !readers.includes(userId) &&
        !courseReaders.includes(userId))
    ) {
      return [];
    }

    return [{
      key: `local-problem-${entry.id}`,
      kind: "localProblem" as const,
      title,
      detail: readString(data.ownerName) || undefined,
      path: `/view-local-problem/${encodeURIComponent(entry.id)}`,
      searchText: `${title} ${readString(data.ownerName)}`.toLocaleLowerCase(),
    }];
  });

  const gammas = gammaDocs.docs.flatMap((entry) => {
    const data = entry.data();
    const name = readString(data.name);
    if (!name) return [];
    const description = readString(data.description);
    const category = readString(data.category);
    return [{
      key: `gamma-${entry.id}`,
      kind: "gamma" as const,
      title: name,
      detail: category || undefined,
      path: `/gammas/${encodeURIComponent(entry.id)}`,
      searchText: `${name} ${description} ${category}`.toLocaleLowerCase(),
    }];
  });

  return { problems, problemSets, courses, localProblems, gammas };
}

async function loadSearchCatalog(userId: string | null): Promise<SearchCatalog> {
  const localProblemQueries = [
    getDocs(query(collection(db, "localProblems"), where("isPublic", "==", true))),
  ];
  if (userId) {
    localProblemQueries.push(
      getDocs(query(collection(db, "localProblems"), where("ownerId", "==", userId))),
      getDocs(query(collection(db, "localProblems"), where("readers", "array-contains", userId))),
      getDocs(query(collection(db, "localProblems"), where("courseReaders", "array-contains", userId)))
    );
  }
  const [problemDocs, problemSetDocs, courseDocs, localProblemDocs, gammaDocs] =
    await Promise.all([
      getDocs(collection(db, "problems")),
      getDocs(query(collection(db, "problemSets"), where("isPublic", "==", true))),
      getDocs(query(collection(db, "courses"), where("isPublic", "==", true))),
      Promise.all(localProblemQueries),
      getDocs(collection(db, "gammas")),
    ]);

  return makeSearchCatalog(
    problemDocs,
    problemSetDocs,
    courseDocs,
    localProblemDocs,
    gammaDocs,
    userId
  );
}

async function searchPeople(searchText: string): Promise<SearchEntry[]> {
  const prefixes = new Set([
    searchText,
    searchText.toLocaleLowerCase(),
    searchText.toLocaleUpperCase(),
    `${searchText.charAt(0).toLocaleUpperCase()}${searchText.slice(1).toLocaleLowerCase()}`,
  ]);
  const snapshots = await Promise.all(
    Array.from(prefixes, (prefix) =>
      getDocs(
        query(
          collection(db, "users"),
          orderBy("nickname"),
          startAt(prefix),
          endAt(`${prefix}\uf8ff`),
          limit(8)
        )
      )
    )
  );
  const people = new Map<string, SearchEntry>();
  const normalizedSearch = searchText.toLocaleLowerCase();

  snapshots.forEach((snapshot) => {
    snapshot.docs.forEach((entry) => {
      const data = entry.data();
      const nickname = readString(data.nickname);
      const uid = readString(data.id) || entry.id;
      if (!nickname || !nickname.toLocaleLowerCase().startsWith(normalizedSearch)) {
        return;
      }

      people.set(uid, {
        key: `person-${uid}`,
        kind: "person",
        title: nickname,
        path: `/profile/${encodeURIComponent(uid)}`,
        searchText: nickname.toLocaleLowerCase(),
      });
    });
  });

  return Array.from(people.values()).slice(0, MAX_RESULTS_PER_GROUP);
}

function matchingEntries(entries: SearchEntry[], searchText: string) {
  return entries
    .filter((entry) => entry.searchText.includes(searchText))
    .sort((left, right) => {
      const leftStarts = left.title.toLocaleLowerCase().startsWith(searchText);
      const rightStarts = right.title.toLocaleLowerCase().startsWith(searchText);
      return Number(rightStarts) - Number(leftStarts);
    })
    .slice(0, MAX_RESULTS_PER_GROUP);
}

export default function GlobalSearch({
  clockText,
  compact,
}: {
  clockText: string;
  compact: boolean;
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const resultsId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const catalogCacheRef = useRef<{
    userId: string | null;
    expiresAt: number;
    promise: Promise<SearchCatalog>;
  } | null>(null);
  const [value, setValue] = useState("");
  const [people, setPeople] = useState<SearchEntry[]>([]);
  const [catalog, setCatalog] = useState<SearchCatalog | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (compact && mobileOpen) searchInputRef.current?.focus();
  }, [compact, mobileOpen]);

  useEffect(() => {
    const searchText = value.trim().toLocaleLowerCase();
    if (!searchText) {
      setPeople([]);
      setCatalog(null);
      setIsLoading(false);
      setHasError(false);
      return;
    }

    setPeople([]);
    setCatalog(null);
    setIsLoading(true);
    setHasError(false);

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        let cachedCatalog = catalogCacheRef.current;
        const userId = auth.currentUser?.uid ?? null;
        if (
          !cachedCatalog ||
          cachedCatalog.userId !== userId ||
          cachedCatalog.expiresAt <= Date.now()
        ) {
          const promise = loadSearchCatalog(userId);
          cachedCatalog = { userId, expiresAt: Date.now() + 60_000, promise };
          catalogCacheRef.current = cachedCatalog;
          promise.catch(() => {
            if (catalogCacheRef.current?.promise === promise) {
              catalogCacheRef.current = null;
            }
          });
        }

        const [nextCatalog, nextPeople] = await Promise.all([
          cachedCatalog.promise,
          searchPeople(searchText),
        ]);
        if (!active) return;
        setCatalog(nextCatalog);
        setPeople(nextPeople);
      } catch (error) {
        console.error("Global search failed:", error);
        if (active) setHasError(true);
      } finally {
        if (active) setIsLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [value]);

  const searchText = value.trim().toLocaleLowerCase();
  const groups = [
    { kind: "person" as const, label: t("search.people"), entries: people },
    {
      kind: "problem" as const,
      label: t("search.problems"),
      entries: matchingEntries(catalog?.problems ?? [], searchText),
    },
    {
      kind: "problemSet" as const,
      label: t("search.problemSets"),
      entries: matchingEntries(catalog?.problemSets ?? [], searchText),
    },
    {
      kind: "course" as const,
      label: t("search.courses"),
      entries: matchingEntries(catalog?.courses ?? [], searchText),
    },
    {
      kind: "localProblem" as const,
      label: t("search.localProblems"),
      entries: matchingEntries(catalog?.localProblems ?? [], searchText),
    },
    {
      kind: "gamma" as const,
      label: t("search.gammas"),
      entries: matchingEntries(catalog?.gammas ?? [], searchText),
    },
  ];
  const hasResults = groups.some((group) => group.entries.length > 0);
  const showResults = isOpen && searchText.length > 0;

  const selectResult = (path: string) => {
    setValue("");
    setIsOpen(false);
    setMobileOpen(false);
    navigate(path);
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsOpen(false);
      if (compact) setMobileOpen(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      if (compact) setMobileOpen(false);
      searchInputRef.current?.blur();
    }
  };

  const renderResults = (mobile = false) => (
    <ResultsPanel
      id={resultsId}
      $mobile={mobile}
      aria-label={t("search.label")}
    >
      {isLoading ? (
        <SearchStatus>{t("search.searching")}</SearchStatus>
      ) : hasError ? (
        <SearchStatus role="alert">{t("search.error")}</SearchStatus>
      ) : !hasResults ? (
        <SearchStatus>{t("search.noResults")}</SearchStatus>
      ) : (
        groups.map(
          (group) =>
            group.entries.length > 0 && (
              <ResultGroup key={group.kind}>
                <ResultGroupTitle>{group.label}</ResultGroupTitle>
                {group.entries.map((entry) => (
                  <ResultButton
                    key={entry.key}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectResult(entry.path)}
                  >
                    <ResultTitle>{entry.title}</ResultTitle>
                    {entry.detail ? (
                      <ResultDetail>{entry.detail}</ResultDetail>
                    ) : null}
                  </ResultButton>
                ))}
              </ResultGroup>
            )
        )
      )}
    </ResultsPanel>
  );

  const renderSearchField = () => (
    <SearchField>
      <SearchGlyph $inField viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="2" />
        <path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </SearchGlyph>
      <SearchInput
        ref={searchInputRef}
        type="search"
        value={value}
        placeholder={clockText}
        aria-label={t("search.label")}
        aria-autocomplete="list"
        aria-expanded={showResults}
        aria-controls={resultsId}
        autoComplete="off"
        onFocus={() => setIsOpen(true)}
        onChange={(event) => {
          setValue(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
    </SearchField>
  );

  return (
    <SearchArea
      $compact={compact}
      onBlur={handleBlur}
    >
      {compact ? (
        <MobileSearchButton
          type="button"
          aria-label={t("search.label")}
          aria-expanded={mobileOpen}
          onClick={() => {
            setMobileOpen((open) => !open);
            setIsOpen(true);
          }}
        >
          <SearchGlyph
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="2" />
            <path d="m16 16 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </SearchGlyph>
        </MobileSearchButton>
      ) : (
        <>
          {renderSearchField()}
          {showResults ? renderResults() : null}
        </>
      )}

      {compact && mobileOpen ? (
        <MobileSearchPanel>
          <MobileSearchHeader>
            {renderSearchField()}
            <CloseSearchButton
              type="button"
              aria-label={t("search.close")}
              onClick={() => {
                setMobileOpen(false);
                setIsOpen(false);
              }}
            >
              ×
            </CloseSearchButton>
          </MobileSearchHeader>
          {showResults ? renderResults(true) : null}
        </MobileSearchPanel>
      ) : null}
    </SearchArea>
  );
}
