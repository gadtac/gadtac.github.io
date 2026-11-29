import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { db } from "../firebase";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  deleteField,
} from "firebase/firestore";
import { getAuth, onAuthStateChanged, User } from "firebase/auth";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import { normalizeProblemTags } from "../game/problem-tags";
import {
  DEFAULT_LATEX_CONSTANTS,
  LATEX_TOLERANCE,
  formatConstantMap,
  parseConstantMap,
  parseSymbolList,
  validateLatexSpec,
} from "../game/latex-answer";
import SideMenu from "./sidemenu";
import { ProblemTagsField } from "./problem-tags-field";
import GadtacTextEditor, {
  Button,
  DeleteIconButton,
  ErrorMessage,
  ProjectList,
  ProjectListItem,
  ProjectTitleClickable,
  type GadtacTextEditorHandle,
} from "./gadtac-text-editor";

const difficulties = ["0", "N", "Z", "Q", "R", "C", "H", "O", "S"] as const;
const answerTypes = ["str", "dig3", "dig5", "dig7", "latex"] as const;
type AnswerType = (typeof answerTypes)[number];

const SuggestionWrapper = styled.div`
  background-color: #2c2200;
  border: 1px solid #ffd700;
  border-radius: 8px;
  padding: 12px 16px;
  color: #ffd700;
  font-size: 15px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
`;

const SuggestionButton = styled.button`
  background-color: #ffd700;
  color: #121212;
  border: none;
  border-radius: 6px;
  padding: 6px 12px;
  font-weight: bold;
  cursor: pointer;
  font-size: 14px;

  &:hover {
    background-color: #e6c200;
  }
`;

const SharingSetting = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 10px 12px;
  color: #dce8f3;
  background: #18212a;
  border: 1px solid #394a59;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.4;
  white-space: normal;
  cursor: pointer;

  input {
    margin: 2px 0 0;
    accent-color: #1d9bf0;
  }
`;

const MetaPanel = styled.div`
  display: grid;
  gap: 12px;
  width: 100%;
  flex-shrink: 0;
  padding: 10px 12px;
  color: #dce8f3;
  background: #18212a;
  border: 1px solid #394a59;
  border-radius: 8px;
`;

const MetaField = styled.label`
  display: grid;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
`;

const Select = styled.select`
  width: 100%;
  max-width: 220px;
  padding: 10px 12px;
  color: #fff;
  background: #0c0c0c;
  border: 1px solid #444;
  border-radius: 6px;
  font: inherit;
`;

const TextInput = styled.input`
  width: 100%;
  max-width: 420px;
  padding: 10px 12px;
  color: #fff;
  background: #0c0c0c;
  border: 1px solid #444;
  border-radius: 6px;
  font: inherit;
  box-sizing: border-box;
`;

const Note = styled.p`
  margin: 0;
  color: #9aa4af;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.45;
`;

const AnswerRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
`;

const AnswerTypeField = styled(MetaField)`
  flex: 0 0 160px;
`;

const AnswerValueField = styled(MetaField)`
  flex: 1 1 240px;
  min-width: 0;
`;

const FormatError = styled.p`
  margin: 0;
  color: #ff8a8a;
  font-size: 13px;
  font-weight: 500;
`;

type Project = {
  id: string;
  title: string;
};

function digitCountFor(answerType: AnswerType): number | null {
  if (!answerType.startsWith("dig")) return null;
  const count = Number(answerType.replace("dig", ""));
  return Number.isInteger(count) && count > 0 ? count : null;
}

function digitsForType(answer: string, count: number): string {
  return answer.replace(/\D/g, "").slice(0, count);
}

function generateNextTitle(baseTitle: string, existingTitles: string[]): string {
  const match = baseTitle.match(/^(.*?)(?:\s+(\d+))?$/);
  let prefix = baseTitle;
  let startNum = 2;

  if (match) {
    prefix = match[1];
    if (match[2]) startNum = parseInt(match[2], 10) + 1;
  }

  let candidate = `${prefix} ${startNum}`;
  let currentNum = startNum;
  while (existingTitles.includes(candidate)) {
    currentNum++;
    candidate = `${prefix} ${currentNum}`;
  }
  return candidate;
}

export default function CreateLocalProblem() {
  const { t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [title, setTitle] = useState("");
  usePageTitle(title);
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [suggestedTitle, setSuggestedTitle] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isCtrlPressed, setIsCtrlPressed] = useState(false);
  const [allowUseInProblemSets, setAllowUseInProblemSets] = useState(false);
  const [difficulty, setDifficulty] = useState("0");
  const [tags, setTags] = useState<string[]>([]);
  const [answerType, setAnswerType] = useState<AnswerType>("str");
  const [latexVariables, setLatexVariables] = useState("x, y");
  const [latexConstants, setLatexConstants] = useState(formatConstantMap(DEFAULT_LATEX_CONSTANTS));
  const editorRef = useRef<GadtacTextEditorHandle>(null);

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsCtrlPressed(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsCtrlPressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      unsubscribe();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const resetToNewProject = () => {
    setTitle("");
    setInput("");
    setAnswer("");
    setCurrentProjectId(null);
    setAllowUseInProblemSets(false);
    setDifficulty("0");
    setTags([]);
    setAnswerType("str");
    setLatexVariables("x, y");
    setLatexConstants(formatConstantMap(DEFAULT_LATEX_CONSTANTS));
    setSuggestedTitle(null);
    setError("");
    editorRef.current?.closeFind();
  };

  const loadProjects = async () => {
    if (!user) {
      setError("Login required.");
      return [];
    }
    try {
      setLoadingList(true);
      setError("");
      const snap = await getDocs(
        query(collection(db, "localProblems"), where("ownerId", "==", user.uid))
      );
      const results = snap.docs.map((projectDoc) => ({
        id: projectDoc.id,
        title: projectDoc.data().title || projectDoc.id,
      }));
      setProjects(results);
      return results;
    } catch (err) {
      console.error("Error loading projects:", err);
      setError(err instanceof Error ? err.message : "An error occurred while loading projects.");
      return [];
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (user) void loadProjects();
  }, [user]);

  const getAnswerFormatError = (): string | null => {
    const trimmed = answer.trim();
    const digitCount = digitCountFor(answerType);
    if (digitCount) {
      if (!new RegExp(`^\\d{${digitCount}}$`).test(trimmed)) {
        return t("localProblem.answerDigits", { type: answerType, count: digitCount });
      }
      return null;
    }
    if (!trimmed) return t("localProblem.answerRequired");
    if (answerType === "latex") {
      try {
        validateLatexSpec({
          expression: trimmed,
          variables: parseSymbolList(latexVariables),
          constants: parseConstantMap(latexConstants),
        });
        return null;
      } catch (latexError) {
        return latexError instanceof Error ? latexError.message : "Invalid LaTeX answer settings.";
      }
    }
    return null;
  };

  const handleAnswerTypeChange = (next: AnswerType) => {
    setAnswerType(next);
    const nextDigitCount = digitCountFor(next);
    if (nextDigitCount) setAnswer(digitsForType(answer, nextDigitCount));
  };

  const handleSave = async (): Promise<boolean> => {
    if (!user) {
      alert("Login required.");
      return false;
    }
    if (!title.trim()) {
      alert("Please enter a title.");
      return false;
    }
    if (!input.trim()) {
      alert("Please enter the context.");
      return false;
    }
    const formatError = getAnswerFormatError();
    if (formatError) {
      setError(formatError);
      alert(formatError);
      return false;
    }

    let latexVariablesList: string[] | undefined;
    let latexConstantsMap: Record<string, number> | undefined;
    if (answerType === "latex") {
      latexVariablesList = parseSymbolList(latexVariables);
      latexConstantsMap = parseConstantMap(latexConstants);
    }

    const trimmedTitle = title.trim();
    const duplicateSnap = await getDocs(
      query(
        collection(db, "localProblems"),
        where("ownerId", "==", user.uid),
        where("title", "==", trimmedTitle)
      )
    );
    const hasDuplicate = duplicateSnap.docs.some((docSnap) => docSnap.id !== currentProjectId);
    if (hasDuplicate) {
      const fetchedProjects = await loadProjects();
      setSuggestedTitle(generateNextTitle(trimmedTitle, fetchedProjects.map((item) => item.title)));
      return false;
    }

    setSuggestedTitle(null);
    const isNewProject = !currentProjectId;
    const ref = currentProjectId
      ? doc(db, "localProblems", currentProjectId)
      : doc(collection(db, "localProblems"));
    const data: Record<string, unknown> = {
      title: trimmedTitle,
      context: input,
      answer: answer.trim(),
      ownerId: user.uid,
      allowUseInProblemSets,
      difficulty,
      tags: normalizeProblemTags(tags),
      answerType,
      timestamp: serverTimestamp(),
    };
    if (answerType === "latex") {
      data.latexVariables = latexVariablesList;
      data.latexConstants = latexConstantsMap;
      data.latexTolerance = LATEX_TOLERANCE;
    } else {
      data.latexVariables = deleteField();
      data.latexConstants = deleteField();
      data.latexTolerance = deleteField();
    }
    if (isNewProject) {
      data.numSolvers = 0;
      data.numSubmissions = 0;
      data.solvers = [];
    }

    try {
      setLoading(true);
      setError("");
      await setDoc(ref, data, { merge: true });
      setCurrentProjectId(ref.id);
      await loadProjects();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : JSON.stringify(err);
      setError(message);
      alert("Error saving project:\n" + message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAndExitOrExit = async () => {
    if (isCtrlPressed) {
      if (
        window.confirm(
          "Are you sure you want to exit without saving? Unsaved changes will be lost."
        )
      ) {
        resetToNewProject();
      }
      return;
    }
    const success = await handleSave();
    if (success) {
      alert("Project saved successfully!");
      resetToNewProject();
    }
  };

  const handleLoadProject = async (projectId: string) => {
    try {
      setError("");
      setSuggestedTitle(null);
      const docSnap = await getDoc(doc(db, "localProblems", projectId));
      if (!docSnap.exists()) {
        alert("Project not found.");
        return;
      }
      const data = docSnap.data();
      setTitle(data.title || "");
      setInput(data.context || "");
      setAllowUseInProblemSets(data.allowUseInProblemSets === true);
      setDifficulty(typeof data.difficulty === "string" ? data.difficulty : "0");
      setTags(normalizeProblemTags(data.tags));
      const loadedType = answerTypes.includes(data.answerType as AnswerType)
        ? (data.answerType as AnswerType)
        : "str";
      const loadedAnswer = String(data.answer || "");
      const loadedDigits = digitCountFor(loadedType);
      setAnswerType(loadedType);
      setAnswer(loadedDigits ? digitsForType(loadedAnswer, loadedDigits) : loadedAnswer);
      setLatexVariables(
        Array.isArray(data.latexVariables) ? data.latexVariables.join(", ") : "x, y"
      );
      setLatexConstants(
        data.latexConstants && typeof data.latexConstants === "object"
          ? formatConstantMap(data.latexConstants as Record<string, number>)
          : formatConstantMap(DEFAULT_LATEX_CONSTANTS)
      );
      setCurrentProjectId(projectId);
      setShowList(false);
      editorRef.current?.closeFind();
    } catch (err) {
      const message = err instanceof Error ? err.message : JSON.stringify(err);
      setError(message);
      alert("Error loading project:\n" + message);
    }
  };

  const deleteProjectById = async (projectId: string) => {
    if (!user) {
      alert("Login required.");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete "${projectId}"?`)) return;
    try {
      setLoading(true);
      await deleteDoc(doc(db, "localProblems", projectId));
      alert(`Problem "${projectId}" has been deleted.`);
      if (currentProjectId === projectId) resetToNewProject();
      await loadProjects();
    } catch (err) {
      const message = err instanceof Error ? err.message : JSON.stringify(err);
      setError(message);
      alert("Error deleting project:\n" + message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!currentProjectId) {
      alert("No active project loaded to share.");
      return;
    }
    const saved = await handleSave();
    if (!saved) return;

    const link = `${window.location.origin}/view-local-problem/${encodeURIComponent(currentProjectId)}`;
    try {
      await navigator.clipboard.writeText(link);
      alert(`Copied project link:\n${link}`);
    } catch {
      alert("Failed to copy link.");
    }
  };

  const formatError = getAnswerFormatError();
  const digitCount = digitCountFor(answerType);

  return (
    <>
      <SideMenu />
      <GadtacTextEditor
        ref={editorRef}
        user={user}
        status={currentProjectId ? `Editing "${currentProjectId}"` : "New Unsaved Project"}
        statusAction={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {user && (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => {
                  const next = !showList;
                  setShowList(next);
                  if (next) void loadProjects();
                }}
              >
                {showList ? "Hide My Projects" : "View My Projects"}
              </Button>
            )}
            {currentProjectId ? (
              <Button danger style={{ padding: "4px 10px", fontSize: "13px" }} onClick={resetToNewProject}>
                Start New Project
              </Button>
            ) : null}
          </div>
        }
        error={
          <>
            {!user && <ErrorMessage>Checking login status...</ErrorMessage>}
            {error && <ErrorMessage>{error}</ErrorMessage>}
          </>
        }
        header={
          suggestedTitle ? (
            <SuggestionWrapper>
              <span>
                Problem &quot;{title}&quot; already exists. Would you like to name it &quot;
                {suggestedTitle}&quot;?
              </span>
              <SuggestionButton
                onClick={() => {
                  setTitle(suggestedTitle);
                  setSuggestedTitle(null);
                }}
              >
                Select &quot;{suggestedTitle}&quot;
              </SuggestionButton>
            </SuggestionWrapper>
          ) : null
        }
        title={title}
        onTitleChange={(next) => {
          setTitle(next);
          setSuggestedTitle(null);
        }}
        titlePlaceholder="Enter problem title..."
        value={input}
        onChange={setInput}
        placeholder="Write your problem here..."
        onSave={async () => {
          const success = await handleSave();
          if (success) alert("Project saved successfully!");
          return success;
        }}
        onExit={handleSaveAndExitOrExit}
        onNew={resetToNewProject}
        onDelete={currentProjectId ? () => deleteProjectById(currentProjectId) : undefined}
        overlay={
          showList ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>My Projects</strong>
                <Button type="button" onClick={() => setShowList(false)}>
                  Hide My Projects
                </Button>
              </div>
              <ProjectList>
                {loadingList ? (
                  <ProjectListItem>Loading projects...</ProjectListItem>
                ) : projects.length === 0 ? (
                  <ProjectListItem>No saved projects found.</ProjectListItem>
                ) : (
                  projects.map((project) => (
                    <ProjectListItem key={project.id}>
                      <ProjectTitleClickable
                        onClick={() => {
                          void handleLoadProject(project.id);
                          setShowList(false);
                        }}
                      >
                        {project.title}
                      </ProjectTitleClickable>
                      <DeleteIconButton
                        onClick={(event) => {
                          event.stopPropagation();
                          void deleteProjectById(project.id);
                        }}
                      >
                        Delete
                      </DeleteIconButton>
                    </ProjectListItem>
                  ))
                )}
              </ProjectList>
            </>
          ) : null
        }
        toolbar={
          <>
            <Button
              onClick={async () => {
                const success = await handleSave();
                if (success) alert("Project saved successfully!");
              }}
              disabled={loading || !user || Boolean(formatError)}
            >
              {loading ? "Saving..." : "Save Project"}
            </Button>
            <Button
              warning={isCtrlPressed}
              onClick={handleSaveAndExitOrExit}
              disabled={loading || (!isCtrlPressed && (!user || Boolean(formatError)))}
            >
              {isCtrlPressed ? "Exit without saving" : "Save and exit"}
            </Button>
            <Button
              onClick={() => {
                const next = !showList;
                setShowList(next);
                if (next) void loadProjects();
              }}
            >
              {showList ? "Hide My Projects" : "View My Projects"}
            </Button>
          </>
        }
      >
        <MetaPanel>
          <AnswerRow>
            <AnswerTypeField>
              {t("localProblem.answerType")}
              <Select
                value={answerType}
                disabled={loading || !user}
                onChange={(event) => handleAnswerTypeChange(event.target.value as AnswerType)}
              >
                {answerTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </AnswerTypeField>
            <AnswerValueField>
              {t("localProblem.answer")}
              <TextInput
                value={answer}
                disabled={loading || !user}
                inputMode={digitCount ? "numeric" : "text"}
                maxLength={digitCount ?? undefined}
                onChange={(event) => {
                  const next = event.target.value;
                  setAnswer(digitCount ? digitsForType(next, digitCount) : next);
                }}
                placeholder={
                  digitCount
                    ? "0".repeat(digitCount)
                    : answerType === "latex"
                    ? "ln |x-y|"
                    : t("localProblem.answer")
                }
              />
            </AnswerValueField>
          </AnswerRow>
          {formatError && <FormatError>{formatError}</FormatError>}
          {answerType === "latex" && (
            <>
              <Note>
                The judge substitutes random values for the variables and accepts an answer if it
                matches within 10^{-3}. Variable symbols and constant symbols cannot collide.
              </Note>
              <MetaField>
                Variables
                <TextInput
                  value={latexVariables}
                  onChange={(event) => setLatexVariables(event.target.value)}
                  placeholder="x, y"
                />
              </MetaField>
              <MetaField>
                Constants
                <TextInput
                  value={latexConstants}
                  onChange={(event) => setLatexConstants(event.target.value)}
                  placeholder="pi=3.1415926535, e=2.71828182845"
                />
              </MetaField>
            </>
          )}
          <MetaField>
            {t("localProblem.difficulty")}
            <Select
              value={difficulty}
              disabled={loading || !user}
              onChange={(event) => setDifficulty(event.target.value)}
            >
              {difficulties.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </MetaField>
          <ProblemTagsField
            tags={tags}
            onChange={setTags}
            label={t("localProblem.tags")}
            inputId="local-problem-tags-input"
          />
          <SharingSetting>
            <input
              type="checkbox"
              checked={allowUseInProblemSets}
              disabled={loading || !user}
              onChange={(event) => setAllowUseInProblemSets(event.target.checked)}
            />
            {t("localProblem.allowUseInProblemSets")}
          </SharingSetting>
          {currentProjectId && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Button onClick={handleCopyShareLink}>Copy Share Link</Button>
              <Button
                danger
                onClick={(event) => {
                  event.stopPropagation();
                  void deleteProjectById(currentProjectId);
                }}
              >
                Delete Problem
              </Button>
            </div>
          )}
        </MetaPanel>
      </GadtacTextEditor>
    </>
  );
}
