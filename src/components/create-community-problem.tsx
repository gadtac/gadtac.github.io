import { FormEvent, useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, query, updateDoc, where } from "firebase/firestore";
import { useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import { syncUserProgress } from "../game/user-progress";
import { getNextProblemNumber } from "../problem-number";
import { parseAttachments, type Attachment } from "../game/attachments";
import { normalizeProblemTags } from "../game/problem-tags";
import { ProblemTagsField } from "./problem-tags-field";
import { usePageTitle } from "../page-title";
import {
  DEFAULT_LATEX_CONSTANTS,
  formatConstantMap,
  prepareSymbolicAnswer,
  symbolicKind,
} from "../game/latex-answer";
import { ANSWER_KINDS, answerLimitOf, normalizeAnswerKind, parseSubtaskList, subtaskListOf } from "../game/answer-kind";

const answerTypes = ANSWER_KINDS;
const difficulties = ["0", "N", "Z", "Q", "R", "C", "H", "O", "S"] as const;
type AnswerType = (typeof answerTypes)[number];

const Page = styled.main`
  width: min(1600px, calc(100% - 48px));
  height: calc(100vh - 88px);
  margin: 72px auto 16px;
`;

const Form = styled.form`
  display: grid;
  grid-template-columns: minmax(360px, 0.85fr) minmax(520px, 1.5fr);
  gap: 12px;
  height: 100%;
  min-height: 0;
`;

const Panel = styled.section`
  min-width: 0;
  min-height: 0;
  padding: 20px;
  overflow: auto;
  background: #121212;
  border: 1px solid #2d3742;
  border-radius: 8px;
`;

const SettingsPanel = styled(Panel)`
  display: grid;
  align-content: start;
  gap: 18px;
`;

const EditorPanel = styled(Panel)`
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 10px;
`;

const PreviewPanel = styled(Panel)`
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 10px;
  background: rgb(0, 57, 32);
  color: #fff;
`;

const StatementColumn = styled.div`
  display: grid;
  grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
  min-height: 0;
`;

const Field = styled.label`
  display: grid;
  gap: 7px;
  font-weight: 600;
`;

const Input = styled.input`
  width: 100%;
  padding: 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0b0f14;
  color: white;
  font: inherit;
`;

const TextArea = styled.textarea`
  width: 100%;
  padding: 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0b0f14;
  color: white;
  font: inherit;
  height: 100%;
  min-height: 0;
  resize: none;
  overflow: auto;
  font-family: "Courier New", Courier, monospace;
`;

const ExampleAnswerArea = styled.textarea`
  width: 100%;
  min-height: 100px;
  padding: 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0b0f14;
  color: white;
  font: inherit;
  resize: vertical;
`;

const Select = styled.select`
  width: 100%;
  padding: 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0b0f14;
  color: white;
  font: inherit;
  appearance: none;
  cursor: pointer;

  option {
    background: #151b22;
    color: white;
  }
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
`;

const Button = styled.button`
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  background: #d7dce1;
  color: #20252b;
  cursor: pointer;
  font-weight: 700;

  &:disabled {
    cursor: wait;
    opacity: 0.65;
  }
`;

const SecondaryButton = styled(Button)`
  background: #374151;
  color: white;
`;

const DangerButton = styled(Button)`
  background: #7a1f1f;
  color: #fff;
`;

const Error = styled.p`
  margin: 0;
  color: #ff8a8a;
`;

const Note = styled.p`
  margin: 0;
  color: #9aa4af;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.45;
`;

const PanelTitle = styled.h1`
  margin: 0;
  font-size: 24px;
`;

const PanelHeading = styled.h2`
  margin: 0;
  font-size: 18px;
`;

const PreviewContent = styled.div`
  height: 100%;
  min-height: 0;
  overflow: auto;
  font-size: 16px;
  white-space: pre-wrap;

  p { margin: 0 0 10px; }
  code { background: #333; color: #ffd700; padding: 2px 4px; border-radius: 4px; }
  pre { overflow-x: auto; padding: 10px; background: #333; }
`;

export default function CreateCommunityProblem() {
  const navigate = useNavigate();
  const { number: editNumberParam } = useParams<{ number?: string }>();
  const editNumber = editNumberParam ? parseInt(editNumberParam, 10) : NaN;
  const editing = Number.isInteger(editNumber);
  const [name, setName] = useState("");
  usePageTitle(name);
  const [statement, setStatement] = useState("");
  const [answer, setAnswer] = useState("");
  const [problemType, setProblemType] = useState<"problem" | "challenge">("problem");
  const [exampleAnswer, setExampleAnswer] = useState("");
  const [answerType, setAnswerType] = useState<AnswerType>("str");
  const [answerMaxLength, setAnswerMaxLength] = useState("");
  const [subtasks, setSubtasks] = useState("");
  const [latexVariables, setLatexVariables] = useState("x, y");
  const [latexConstants, setLatexConstants] = useState(formatConstantMap(DEFAULT_LATEX_CONSTANTS));
  const [difficulty, setDifficulty] = useState("0");
  const [tags, setTags] = useState<string[]>([]);
  const [hints, setHints] = useState<string[]>([""]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [existingAttachments, setExistingAttachments] = useState<Attachment[]>([]);
  const [problemDocId, setProblemDocId] = useState<string | null>(null);
  const [allowedToEdit, setAllowedToEdit] = useState(!editing);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        navigate("/login", { replace: true });
        return;
      }

      try {
        const snapshot = await getUserDocument(user.uid);
        const nextNickname = snapshot?.data()?.nickname;
        if (typeof nextNickname !== "string" || !nextNickname.trim()) {
          setError("Set a nickname on your profile before creating a problem.");
          setNickname(null);
          return;
        }
        setNickname(nextNickname.trim());
        const userData = snapshot?.data();
        setIsAdmin(userData?.isAdmin === true || userData?.nickname === "goto");
      } catch (loadError) {
        console.error("Error loading profile:", loadError);
        setError("Could not load your profile.");
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (!editing || !nickname) return;

    const loadProblem = async () => {
      try {
        const snapshot = await getDocs(
          query(collection(db, "problems"), where("number", "==", editNumber))
        );
        if (snapshot.empty) {
          setError(`Problem ${editNumber} was not found.`);
          setAllowedToEdit(false);
          return;
        }
        const problemDoc = snapshot.docs[0];
        const data = problemDoc.data();
        const creatorUID = typeof data.creatorUID === "string" ? data.creatorUID : "";
        const user = auth.currentUser;
        const canEdit =
          nickname === "goto" ||
          isAdmin ||
          Boolean(user && creatorUID && creatorUID === user.uid);
        if (!canEdit) {
          setError("Only goto and the creator of this problem can edit it.");
          setAllowedToEdit(false);
          return;
        }
        setAllowedToEdit(true);
        setProblemDocId(problemDoc.id);
        setName(typeof data.name === "string" ? data.name : "");
        setStatement(typeof data.statement === "string" ? data.statement : "");
        setAnswer(typeof data.answer === "string" ? data.answer : "");
        setProblemType(data.isChallenge === true ? "challenge" : "problem");
        setExampleAnswer(typeof data.exampleAnswer === "string" ? data.exampleAnswer : "");
        setAnswerType(normalizeAnswerKind(data.answerType));
        setAnswerMaxLength(answerLimitOf(data.answerMaxLength) ? String(answerLimitOf(data.answerMaxLength)) : "");
        setSubtasks(subtaskListOf(data.subtasks).join(", "));
        setDifficulty(typeof data.difficulty === "string" ? data.difficulty : "0");
        setTags(normalizeProblemTags(data.tags));
        setHints(Array.isArray(data.hints) && data.hints.length > 0 ? data.hints.map(String) : [""]);
        setExistingAttachments(parseAttachments(data.attachments));
        setLatexVariables(
          Array.isArray(data.latexVariables) ? data.latexVariables.join(", ") : "x, y"
        );
        setLatexConstants(
          data.latexConstants && typeof data.latexConstants === "object"
            ? formatConstantMap(data.latexConstants as Record<string, number>)
            : formatConstantMap(DEFAULT_LATEX_CONSTANTS)
        );
      } catch (loadError) {
        console.error("Error loading problem:", loadError);
        setError("Could not load this problem.");
        setAllowedToEdit(false);
      }
    };

    loadProblem();
  }, [editing, editNumber, nickname, isAdmin]);

  const updateHint = (index: number, value: string) => {
    setHints((current) => current.map((hint, i) => (i === index ? value : hint)));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    const user = auth.currentUser;
    if (!user || !nickname) {
      setError("Sign in with a nickname to create a problem.");
      return;
    }
    if (editing && (!allowedToEdit || !problemDocId)) {
      setError("You cannot edit this problem.");
      return;
    }

    if (!name.trim() || !statement.trim() || !answer.trim()) {
      setError("Problem name, statement, and answer are required.");
      return;
    }

    const trimmedAnswer = answer.trim();
    let symbolic: ReturnType<typeof prepareSymbolicAnswer> = null;
    if (symbolicKind(answerType)) {
      try {
        symbolic = prepareSymbolicAnswer(answerType, trimmedAnswer, latexVariables, latexConstants);
      } catch (latexError) {
        setError(
          latexError instanceof Error
            ? String((latexError as { message?: unknown }).message || "Invalid expression settings.")
            : "Invalid expression settings."
        );
        return;
      }
    } else if (answerType !== "str") {
      const digits = Number(answerType.replace("dig", ""));
      if (!new RegExp(`^\\d{${digits}}$`).test(trimmedAnswer)) {
        setError(`A ${answerType} answer must be exactly ${digits} digits.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const latexFields = symbolic || {};
      const limit = answerLimitOf(answerMaxLength);
      const extraFields = {
        ...(limit ? { answerMaxLength: limit } : { answerMaxLength: null }),
        subtasks: parseSubtaskList(subtasks),
      };

      if (editing && problemDocId) {
        await updateDoc(doc(db, "problems", problemDocId), {
          name: name.trim(),
          statement: statement.trim(),
          answer: trimmedAnswer,
          answerType,
          isChallenge: problemType === "challenge",
          exampleAnswer: problemType === "challenge" ? exampleAnswer.trim() : "",
          ...latexFields,
          ...extraFields,
          difficulty,
          tags,
          hints: hints.map((hint) => hint.trim()).filter(Boolean),
          attachments: existingAttachments,
        });
        navigate(`/problems/${editNumber}`);
        return;
      }

      const problemNumber = await getNextProblemNumber();
      const existing = await getDocs(
        query(collection(db, "problems"), where("number", "==", problemNumber))
      );
      if (!existing.empty) {
        setError(`Problem number ${problemNumber} is already in use. Please try again.`);
        return;
      }

      await addDoc(collection(db, "problems"), {
        number: problemNumber,
        name: name.trim(),
        statement: statement.trim(),
        answer: trimmedAnswer,
        answerType,
        isChallenge: problemType === "challenge",
        exampleAnswer: problemType === "challenge" ? exampleAnswer.trim() : "",
        ...latexFields,
        ...extraFields,
        difficulty,
        tags,
        hints: hints.map((hint) => hint.trim()).filter(Boolean),
        solverNames: [""],
        solvers: 0,
        submissions: 0,
        creator: nickname,
        creatorUID: user.uid,
        attachments: existingAttachments,
      });
      await syncUserProgress(user.uid, { force: true });
      navigate(`/problems/${problemNumber}`);
    } catch (submissionError) {
      console.error("Error saving problem:", submissionError);
      setError(
        editing
          ? "Problem update failed. Check that you are signed in and try again."
          : "Problem creation failed. Check that you are signed in and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Form onSubmit={handleSubmit}>
          <SettingsPanel>
            <PanelTitle>{editing ? `Edit problem ${editNumber}` : "Create problem"}</PanelTitle>
            <Note>
              {editing
                ? "Changes apply immediately. The problem number, creator, and solver stats stay the same."
                : nickname === "goto"
                ? "This registers a public problem as GADTAC Official."
                : "This registers a public problem in Playground. It is attributed to you, not GADTAC Official."}
            </Note>
            <Field>
              Problem name
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field>
              Answer
              <Input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={answerType === "eqn" ? "x^2+3x=0" : answerType === "expr" ? "x+2" : ""}
                required
              />
            </Field>
            <Field>
              Problem type
              <Select
                value={problemType}
                onChange={(event) =>
                  setProblemType(event.target.value as "problem" | "challenge")
                }
              >
                <option value="problem">Problem</option>
                <option value="challenge">Challenge</option>
              </Select>
            </Field>
            {problemType === "challenge" && (
              <Field>
                Example answer
                <ExampleAnswerArea
                  value={exampleAnswer}
                  onChange={(event) => setExampleAnswer(event.target.value)}
                  placeholder="An example response shown to Challenge submitters..."
                />
              </Field>
            )}
            <Field>
              Answer type
              <Select
                value={answerType}
                onChange={(e) => setAnswerType(e.target.value as AnswerType)}
              >
                {answerTypes.map((type) => (
                  <option key={type} value={type}>
                    {type === "expr" ? "Expression" : type === "eqn" ? "Equation" : type}
                  </option>
                ))}
              </Select>
            </Field>
            {(answerType === "str" || symbolicKind(answerType)) && (
              <Field>
                Character limit
                <Input
                  value={answerMaxLength}
                  inputMode="numeric"
                  placeholder="No limit"
                  onChange={(event) => setAnswerMaxLength(event.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                />
              </Field>
            )}
            <Field>
              Subtasks
              <Input value={subtasks} placeholder="12, 13" onChange={(event) => setSubtasks(event.target.value)} />
            </Field>
            {symbolicKind(answerType) && (
              <>
                <Note>
                  {answerType === "eqn"
                    ? "Form A=B, for example x^2+3x=0."
                    : "Form A, for example x+2."}{" "}
                  The judge substitutes random values and accepts a match within 10^{-3}.
                </Note>
                <Field>
                  Variables
                  <Input
                    value={latexVariables}
                    onChange={(e) => setLatexVariables(e.target.value)}
                    placeholder="x, y"
                    required
                  />
                </Field>
                <Field>
                  Constants
                  <Input
                    value={latexConstants}
                    onChange={(e) => setLatexConstants(e.target.value)}
                    placeholder="pi=3.1415926535, e=2.71828182845"
                    required
                  />
                </Field>
                <Note>Tolerance is fixed at 10^{-3}.</Note>
              </>
            )}
            <Field>
              Difficulty
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                {difficulties.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </Field>
            <ProblemTagsField tags={tags} onChange={setTags} />
            <div>
              <strong>Hints</strong>
              {hints.map((hint, index) => (
                <ButtonRow key={index} style={{ marginTop: 8 }}>
                  <Input
                    aria-label={`Hint ${index + 1}`}
                    placeholder={`Hint ${index + 1}`}
                    value={hint}
                    onChange={(e) => updateHint(index, e.target.value)}
                  />
                  {hints.length > 1 && (
                    <SecondaryButton
                      type="button"
                      onClick={() => setHints((items) => items.filter((_, i) => i !== index))}
                    >
                      Remove
                    </SecondaryButton>
                  )}
                </ButtonRow>
              ))}
              <SecondaryButton
                type="button"
                style={{ marginTop: 8 }}
                onClick={() => setHints((items) => [...items, ""])}
              >
                Add hint
              </SecondaryButton>
            </div>
            {existingAttachments.length > 0 && (
              <Note>
                Existing attachments ({existingAttachments.map((file) => file.name).join(", ")})
                will stay attached.
              </Note>
            )}
            {error && <Error>{error}</Error>}
            <ButtonRow>
              <Button type="submit" disabled={submitting || !nickname || (editing && !allowedToEdit)}>
                {submitting
                  ? editing
                    ? "Saving..."
                    : "Creating..."
                  : editing
                  ? "Save changes"
                  : "Create problem"}
              </Button>
              {editing && allowedToEdit && problemDocId ? (
                <DangerButton
                  type="button"
                  onClick={() => {
                    if (!window.confirm("Delete this problem? This cannot be undone.")) return;
                    void deleteDoc(doc(db, "problems", problemDocId))
                      .then(() => navigate("/playground"))
                      .catch((deleteError) => {
                        console.error(deleteError);
                        setError(
                          deleteError instanceof Error
                            ? deleteError.message
                            : "Could not delete the problem."
                        );
                      });
                  }}
                >
                  Delete problem
                </DangerButton>
              ) : null}
            </ButtonRow>
          </SettingsPanel>

          <StatementColumn>
            <EditorPanel>
              <PanelHeading>Statement</PanelHeading>
              <TextArea
                value={statement}
                onChange={(e) => setStatement(e.target.value)}
                placeholder="Write the problem statement in Markdown or LaTeX..."
                required
              />
            </EditorPanel>
            <PreviewPanel>
              <PanelHeading>Preview</PanelHeading>
              <PreviewContent>
                <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {statement || "Statement preview"}
                </ReactMarkdown>
              </PreviewContent>
            </PreviewPanel>
          </StatementColumn>
        </Form>
      </Page>
    </>
  );
}
