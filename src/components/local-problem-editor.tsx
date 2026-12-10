import { useEffect, useRef, useState, type ReactNode } from "react";
import styled from "styled-components";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "../firebase";
import { useLanguage } from "../language";
import {
  claimEditAccess,
  copyText,
  getOrCreateEditToken,
  hasEditAccess,
} from "../game/edit-share";
import { rememberSharedProject } from "../game/shared-projects";
import { normalizeProblemTags } from "../game/problem-tags";
import {
  DEFAULT_LATEX_CONSTANTS,
  LATEX_TOLERANCE,
  formatConstantMap,
  parseConstantMap,
  parseSymbolList,
  validateLatexSpec,
} from "../game/latex-answer";
import { ProblemTagsField } from "./problem-tags-field";
import ResourceShareDialog from "./resource-share-dialog";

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

const ExampleAnswerTextArea = styled.textarea`
  width: 100%;
  min-height: 110px;
  padding: 10px 12px;
  color: #fff;
  background: #0c0c0c;
  border: 1px solid #444;
  border-radius: 6px;
  font: inherit;
  resize: vertical;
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

type LocalProblemEditorOptions = {
  active: boolean;
  projectId?: string;
  editToken: string | null;
  user: User | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  onSaved: (problem: { id: string; title: string }) => void;
  onDeleted: (id: string) => void;
};

export type LocalProblemEditorState = {
  title: string;
  onTitleChange: (title: string) => void;
  input: string;
  onInputChange: (input: string) => void;
  status: string;
  projectId: string | null;
  canShare: boolean;
  readonly: boolean;
  loading: boolean;
  isDirty: boolean;
  error: string;
  titlePlaceholder: string;
  placeholder: string;
  header: ReactNode;
  metadata: ReactNode;
  shareDialog: ReactNode;
  onSave: (asNew?: boolean) => Promise<boolean>;
  onSaveAs: () => Promise<boolean>;
  onExit: (skipSave?: boolean) => Promise<void>;
  onNew: () => void;
  onCopyViewLink: () => Promise<void>;
  onCopyEditLink: () => Promise<void>;
  onOpenShare: () => void;
  onDeleteById: (id: string, title?: string) => Promise<void>;
  onDelete?: () => void;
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

export function useLocalProblemEditor({
  active,
  projectId,
  editToken,
  user,
  onOpen,
  onClose,
  onSaved,
  onDeleted,
}: LocalProblemEditorOptions): LocalProblemEditorState {
  const { t } = useLanguage();
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState("");
  const [isChallenge, setIsChallenge] = useState(false);
  const [exampleAnswer, setExampleAnswer] = useState("");
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [suggestedTitle, setSuggestedTitle] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [allowUseInProblemSets, setAllowUseInProblemSets] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [difficulty, setDifficulty] = useState("0");
  const [tags, setTags] = useState<string[]>([]);
  const [answerType, setAnswerType] = useState<AnswerType>("str");
  const [latexVariables, setLatexVariables] = useState("x, y");
  const [latexConstants, setLatexConstants] = useState(formatConstantMap(DEFAULT_LATEX_CONSTANTS));
  const [readonly, setReadonly] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [sharedReaders, setSharedReaders] = useState<string[]>([]);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [linkAccess, setLinkAccess] = useState(false);
  const loadGenerationRef = useRef(0);
  const baselineRef = useRef<string | null>(null);

  const signatureFor = (values: {
    title: string;
    input: string;
    answer: string;
    isChallenge: boolean;
    exampleAnswer: string;
    allowUseInProblemSets: boolean;
    isPublic: boolean;
    difficulty: string;
    tags: string[];
    answerType: AnswerType;
    latexVariables: string;
    latexConstants: string;
  }) =>
    JSON.stringify([
      values.title,
      values.input,
      values.answer,
      values.isChallenge,
      values.exampleAnswer,
      values.allowUseInProblemSets,
      values.isPublic,
      values.difficulty,
      values.tags,
      values.answerType,
      values.latexVariables,
      values.latexConstants,
    ]);

  const currentSignature = signatureFor({
    title,
    input,
    answer,
    isChallenge,
    exampleAnswer,
    allowUseInProblemSets,
    isPublic,
    difficulty,
    tags,
    answerType,
    latexVariables,
    latexConstants,
  });
  const isDirty = baselineRef.current !== null && baselineRef.current !== currentSignature;

  const resetToNewProject = () => {
    const defaults = {
      title: "",
      input: "",
      answer: "",
      isChallenge: false,
      exampleAnswer: "",
      allowUseInProblemSets: false,
      isPublic: false,
      difficulty: "0",
      tags: [] as string[],
      answerType: "str" as AnswerType,
      latexVariables: "x, y",
      latexConstants: formatConstantMap(DEFAULT_LATEX_CONSTANTS),
    };
    baselineRef.current = signatureFor(defaults);
    setTitle("");
    setInput("");
    setAnswer("");
    setIsChallenge(false);
    setExampleAnswer("");
    setCurrentProjectId(null);
    setAllowUseInProblemSets(false);
    setIsPublic(false);
    setDifficulty("0");
    setTags([]);
    setAnswerType("str");
    setLatexVariables("x, y");
    setLatexConstants(formatConstantMap(DEFAULT_LATEX_CONSTANTS));
    setSuggestedTitle(null);
    setError("");
    setReadonly(false);
    setCanShare(false);
    setSharedReaders([]);
    setLinkAccess(false);
    setShareDialogOpen(false);
  };

  const handleLoadProject = async (id: string, generation: number) => {
    try {
      setLoading(true);
      setError("");
      setSuggestedTitle(null);
      const docSnap = await getDoc(doc(db, "localProblems", id));
      if (generation !== loadGenerationRef.current) return;
      if (!docSnap.exists()) {
        setError("Project not found.");
        return;
      }

      const data = docSnap.data();
      const isOwner = user != null && data.ownerId === user.uid;
      let canWrite = isOwner;
      if (user && !canWrite && editToken) {
        try {
          await claimEditAccess("localProblems", id, user.uid, editToken);
          canWrite = true;
        } catch (claimError) {
          console.error(claimError);
        }
      }
      if (generation !== loadGenerationRef.current) return;
      if (user && !canWrite) {
        canWrite = await hasEditAccess("localProblems", id, user.uid);
      }
      if (generation !== loadGenerationRef.current) return;

      const loadedTitle = typeof data.title === "string" ? data.title : "";
      const loadedInput = typeof data.context === "string" ? data.context : "";
      const loadedIsChallenge = data.isChallenge === true;
      const loadedExampleAnswer =
        typeof data.exampleAnswer === "string" ? data.exampleAnswer : "";
      const loadedAllowUseInProblemSets = data.allowUseInProblemSets === true;
      const loadedIsPublic = data.isPublic === true;
      const loadedDifficulty = typeof data.difficulty === "string" ? data.difficulty : "0";
      const loadedTags = normalizeProblemTags(data.tags);
      const loadedType = answerTypes.includes(data.answerType as AnswerType)
        ? (data.answerType as AnswerType)
        : "str";
      const rawAnswer = String(data.answer || "");
      const loadedDigitCount = digitCountFor(loadedType);
      const loadedAnswer = loadedDigitCount
        ? digitsForType(rawAnswer, loadedDigitCount)
        : rawAnswer;
      const loadedLatexVariables =
        Array.isArray(data.latexVariables) ? data.latexVariables.join(", ") : "x, y";
      const loadedLatexConstants =
        data.latexConstants && typeof data.latexConstants === "object"
          ? formatConstantMap(data.latexConstants as Record<string, number>)
          : formatConstantMap(DEFAULT_LATEX_CONSTANTS);
      baselineRef.current = signatureFor({
        title: loadedTitle,
        input: loadedInput,
        answer: loadedAnswer,
        isChallenge: loadedIsChallenge,
        exampleAnswer: loadedExampleAnswer,
        allowUseInProblemSets: loadedAllowUseInProblemSets,
        isPublic: loadedIsPublic,
        difficulty: loadedDifficulty,
        tags: loadedTags,
        answerType: loadedType,
        latexVariables: loadedLatexVariables,
        latexConstants: loadedLatexConstants,
      });

      setCanShare(isOwner);
      setReadonly(!canWrite);
      setTitle(loadedTitle);
      setInput(loadedInput);
      setIsChallenge(loadedIsChallenge);
      setExampleAnswer(loadedExampleAnswer);
      setAllowUseInProblemSets(loadedAllowUseInProblemSets);
      setIsPublic(loadedIsPublic);
      setLinkAccess(data.linkAccess === true);
      setSharedReaders(
        Array.isArray(data.readers)
          ? data.readers.filter((uid): uid is string => typeof uid === "string")
          : []
      );
      setDifficulty(loadedDifficulty);
      setTags(loadedTags);
      setAnswerType(loadedType);
      setAnswer(loadedAnswer);
      setLatexVariables(loadedLatexVariables);
      setLatexConstants(loadedLatexConstants);
      setCurrentProjectId(id);
      const readers = Array.isArray(data.readers)
        ? data.readers.filter((uid): uid is string => typeof uid === "string")
        : [];
      const ownerId = typeof data.ownerId === "string" ? data.ownerId : "";
      if (
        user &&
        !isOwner &&
        ownerId &&
        (canWrite || data.linkAccess === true || readers.includes(user.uid))
      ) {
        void rememberSharedProject(user.uid, {
          id,
          collection: "localProblems",
          kind: "localProblem",
          title: loadedTitle || id,
          ownerId,
          linkAccess: data.linkAccess === true,
          access: canWrite ? "edit" : "view",
          shared: true,
        });
      }
    } catch (loadError) {
      if (generation === loadGenerationRef.current) {
        const message = loadError instanceof Error ? loadError.message : JSON.stringify(loadError);
        setError(message);
      }
    } finally {
      if (generation === loadGenerationRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const generation = ++loadGenerationRef.current;
    if (!active) return;
    if (!projectId) {
      resetToNewProject();
      setLoading(false);
      return;
    }
    if (user) void handleLoadProject(projectId, generation);
    return () => {
      loadGenerationRef.current++;
    };
  }, [active, projectId, editToken, user]);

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

  const handleSave = async (asNew = false): Promise<boolean> => {
    if (!user) {
      alert("Login required.");
      return false;
    }
    if (readonly) return false;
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

    let trimmedTitle = title.trim();
    if (asNew || !currentProjectId || canShare) {
      const duplicateSnap = await getDocs(
        query(
          collection(db, "localProblems"),
          where("ownerId", "==", user.uid),
          where("title", "==", trimmedTitle)
        )
      );
      const hasDuplicate = duplicateSnap.docs.some(
        (entry) => asNew || entry.id !== currentProjectId
      );
      if (hasDuplicate) {
        const nextTitle = generateNextTitle(
          trimmedTitle,
          duplicateSnap.docs.map((entry) => String(entry.data().title || ""))
        );
        if (asNew) {
          trimmedTitle = nextTitle;
          setTitle(nextTitle);
        } else {
          setSuggestedTitle(nextTitle);
          return false;
        }
      }
    }

    setSuggestedTitle(null);
    const isNewProject = asNew || !currentProjectId;
    const ref = isNewProject
      ? doc(collection(db, "localProblems"))
      : doc(db, "localProblems", currentProjectId);
    const normalizedTags = normalizeProblemTags(tags);
    const savedExampleAnswer = isChallenge ? exampleAnswer.trim() : "";
    const data: Record<string, unknown> = {
      title: trimmedTitle,
      context: input,
      answer: answer.trim(),
      isChallenge,
      exampleAnswer: savedExampleAnswer,
      allowUseInProblemSets,
      isPublic,
      linkAccess,
      difficulty,
      tags: normalizedTags,
      answerType,
      timestamp: serverTimestamp(),
    };
    if (isNewProject) data.ownerId = user.uid;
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
      setCanShare(true);
      setReadonly(false);
      setTitle(trimmedTitle);
      setAnswer(answer.trim());
      setExampleAnswer(savedExampleAnswer);
      setTags(normalizedTags);
      baselineRef.current = signatureFor({
        title: trimmedTitle,
        input,
        answer: answer.trim(),
        isChallenge,
        exampleAnswer: savedExampleAnswer,
        allowUseInProblemSets,
        isPublic,
        difficulty,
        tags: normalizedTags,
        answerType,
        latexVariables,
        latexConstants,
      });
      onSaved({ id: ref.id, title: trimmedTitle });
      if (isNewProject) onOpen(ref.id);
      return true;
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : JSON.stringify(saveError);
      setError(message);
      alert("Error saving project:\n" + message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleExit = async (skipSave = false) => {
    if (readonly) {
      onClose();
      return;
    }
    if (skipSave) {
      if (
        window.confirm(
          "Are you sure you want to exit without saving? Unsaved changes will be lost."
        )
      ) {
        onClose();
      }
      return;
    }
    if (await handleSave()) {
      alert("Local problem saved successfully!");
      onClose();
    }
  };

  const deleteProject = async (id: string, problemTitle?: string) => {
    if (!user) {
      alert("Login required.");
      return;
    }
    const displayTitle =
      problemTitle?.trim() || (currentProjectId === id ? title.trim() : "") || id;
    if (!window.confirm(`Are you sure you want to delete "${displayTitle}"?`)) return;
    try {
      setLoading(true);
      await deleteDoc(doc(db, "localProblems", id));
      onDeleted(id);
      alert(`Local problem "${displayTitle}" has been deleted.`);
      if (active && currentProjectId === id) onClose();
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : JSON.stringify(deleteError);
      setError(message);
      alert("Error deleting project:\n" + message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyViewLink = async () => {
    if (!currentProjectId) {
      alert("No active project loaded to share.");
      return;
    }
    const link = `${window.location.origin}/view-local-problem/${encodeURIComponent(currentProjectId)}`;
    try {
      if (!linkAccess) {
        await updateDoc(doc(db, "localProblems", currentProjectId), { linkAccess: true });
        setLinkAccess(true);
      }
      await copyText(link);
      alert("Copied view link.");
    } catch {
      alert("Failed to copy link.");
    }
  };

  const handleCopyEditLink = async () => {
    if (!currentProjectId) {
      alert("No active project loaded to share.");
      return;
    }
    if (!readonly && !(await handleSave())) return;
    try {
      const token = await getOrCreateEditToken("localProblems", currentProjectId);
      const params = new URLSearchParams({ localProblem: currentProjectId, edit: token });
      await copyText(`${window.location.origin}/notes?${params.toString()}`);
      alert("Copied edit link.");
    } catch (copyError) {
      alert(copyError instanceof Error ? copyError.message : "Failed to copy link.");
    }
  };

  const onTitleChange = (next: string) => {
    setTitle(next);
    setSuggestedTitle(null);
  };

  const formatError = getAnswerFormatError();
  const digitCount = digitCountFor(answerType);
  const header = suggestedTitle ? (
    <SuggestionWrapper>
      <span>
        Problem &quot;{title}&quot; already exists. Would you like to name it &quot;
        {suggestedTitle}&quot;?
      </span>
      <SuggestionButton
        type="button"
        onClick={() => {
          setTitle(suggestedTitle);
          setSuggestedTitle(null);
        }}
      >
        Select &quot;{suggestedTitle}&quot;
      </SuggestionButton>
    </SuggestionWrapper>
  ) : null;

  const metadata = (
    <MetaPanel>
      <AnswerRow>
        <AnswerTypeField>
          {t("localProblem.answerType")}
          <Select
            value={answerType}
            disabled={loading || !user || readonly}
            onChange={(event) => {
              const next = event.target.value as AnswerType;
              setAnswerType(next);
              const nextDigitCount = digitCountFor(next);
              if (nextDigitCount) setAnswer(digitsForType(answer, nextDigitCount));
            }}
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
            disabled={loading || !user || readonly}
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
      <SharingSetting>
        <input
          type="checkbox"
          checked={isChallenge}
          disabled={loading || !user || readonly}
          onChange={(event) => setIsChallenge(event.target.checked)}
        />
        Challenge mode
      </SharingSetting>
      {isChallenge && (
        <MetaField>
          Example answer
          <ExampleAnswerTextArea
            value={exampleAnswer}
            disabled={loading || !user || readonly}
            onChange={(event) => setExampleAnswer(event.target.value)}
            placeholder="Shown to users who submit a Challenge Delta or solve the problem."
          />
        </MetaField>
      )}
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
              disabled={loading || !user || readonly}
              onChange={(event) => setLatexVariables(event.target.value)}
              placeholder="x, y"
            />
          </MetaField>
          <MetaField>
            Constants
            <TextInput
              value={latexConstants}
              disabled={loading || !user || readonly}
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
          disabled={loading || !user || readonly}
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
          disabled={loading || !user || readonly}
          onChange={(event) => setAllowUseInProblemSets(event.target.checked)}
        />
        {t("localProblem.allowUseInProblemSets")}
      </SharingSetting>
      <SharingSetting>
        <input
          type="checkbox"
          checked={isPublic}
          disabled={loading || !user || readonly || (currentProjectId !== null && !canShare)}
          onChange={(event) => setIsPublic(event.target.checked)}
        />
        {t("localProblem.publishToCommunity")}
      </SharingSetting>
    </MetaPanel>
  );

  const shareDialog =
    shareDialogOpen && currentProjectId ? (
      <ResourceShareDialog
        collectionName="localProblems"
        resourceId={currentProjectId}
        resourceTitle={title}
        resourcePath={`/view-local-problem/${encodeURIComponent(currentProjectId)}`}
        sharedWith={sharedReaders}
        linkAccess={linkAccess}
        onSharedWithChange={setSharedReaders}
        onLinkAccessChange={setLinkAccess}
        onClose={() => setShareDialogOpen(false)}
      />
    ) : null;

  return {
    title,
    onTitleChange,
    input,
    onInputChange: setInput,
    status: currentProjectId
      ? `${readonly ? "Viewing" : "Editing"} "${title.trim() || currentProjectId}"`
      : loading
        ? t("localProblem.loading")
        : t("localProblem.new"),
    projectId: currentProjectId,
    canShare,
    readonly,
    loading,
    isDirty,
    error,
    titlePlaceholder: "Enter problem title...",
    placeholder: "Write your problem here...",
    header,
    metadata,
    shareDialog,
    onSave: handleSave,
    onSaveAs: () => handleSave(true),
    onExit: handleExit,
    onNew: resetToNewProject,
    onCopyViewLink: handleCopyViewLink,
    onCopyEditLink: handleCopyEditLink,
    onOpenShare: () => setShareDialogOpen(true),
    onDeleteById: deleteProject,
    onDelete:
      currentProjectId && canShare
        ? () => void deleteProject(currentProjectId)
        : undefined,
  };
}
