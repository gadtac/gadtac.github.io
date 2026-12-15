import { FormEvent, useEffect, useState } from "react";
import { addDoc, collection, getDocs, query, where } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import {
  getUserDocument,
  migrateUserDocument,
} from "../user-document";
import { getNextProblemNumber } from "../problem-number";
import { ProblemTagsField } from "./problem-tags-field";
import {
  DEFAULT_LATEX_CONSTANTS,
  formatConstantMap,
  prepareSymbolicAnswer,
  symbolicKind,
} from "../game/latex-answer";
import { ANSWER_KINDS, answerLimitOf, parseSubtaskList } from "../game/answer-kind";

const answerTypes = ANSWER_KINDS;
const difficulties = ["0", "N", "Z", "Q", "R", "C", "H", "O", "S"] as const;
type AnswerType = (typeof answerTypes)[number];
type SourceMode = "omit" | "manual" | "user";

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

const SourceOptions = styled.div`
  display: grid;
  gap: 8px;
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

const Error = styled.p`
  margin: 0;
  color: #ff8a8a;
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

export default function CreateProblem() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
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
  const [sourceMode, setSourceMode] = useState<SourceMode>("omit");
  const [manualSource, setManualSource] = useState("");
  const [manualSourceLink, setManualSourceLink] = useState("");
  const [sourceNickname, setSourceNickname] = useState("");
  const [userSourceLink, setUserSourceLink] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        setIsAdmin(false);
        navigate("/login", { replace: true });
        return;
      }

      try {
        // Firestore rules authorize administrators from users/{uid}. Older
        // accounts can still use a legacy document ID, so migrate it before
        // checking the same document the rules will evaluate.
        await migrateUserDocument(user.uid);
        const userDocument = await getUserDocument(user.uid);
        const userData = userDocument?.data();
        setIsAdmin(userData?.isAdmin === true || userData?.nickname === "goto");
      } catch (adminError) {
        console.error("Error loading administrator status:", adminError);
        setIsAdmin(false);
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  const updateHint = (index: number, value: string) => {
    setHints((current) => current.map((hint, i) => (i === index ? value : hint)));
  };

  const fillUserProfileLink = async () => {
    const nickname = sourceNickname.trim();
    if (!nickname) return;

    try {
      const users = await getDocs(
        query(collection(db, "users"), where("nickname", "==", nickname))
      );
      if (users.empty) {
        setError("No GADTAC user has that nickname.");
        return;
      }

      const sourceUser = users.docs[0];
      const sourceUserId = sourceUser.data().id || sourceUser.id;
      setUserSourceLink(`${window.location.origin}/profile/${sourceUserId}`);
      setError("");
    } catch (lookupError) {
      console.error("Error finding GADTAC user:", lookupError);
      setError("Could not look up that GADTAC user.");
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    if (!name.trim() || !statement.trim() || !answer.trim()) {
      setError("Problem name, statement, and answer are required.");
      return;
    }
    if (sourceMode === "manual" && !manualSource.trim()) {
      setError("Enter a source or select a different source option.");
      return;
    }
    if (sourceMode === "user" && !sourceNickname.trim()) {
      setError("Enter a GADTAC user nickname.");
      return;
    }

    let symbolic: ReturnType<typeof prepareSymbolicAnswer> = null;
    if (symbolicKind(answerType)) {
      try {
        symbolic = prepareSymbolicAnswer(answerType, answer.trim(), latexVariables, latexConstants);
      } catch (latexError) {
        setError(
          latexError instanceof Error
            ? String((latexError as { message?: unknown }).message || "Invalid expression settings.")
            : "Invalid expression settings."
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const problemNumber = await getNextProblemNumber();
      const existing = await getDocs(
        query(collection(db, "problems"), where("number", "==", problemNumber))
      );
      if (!existing.empty) {
        setError(`Problem number ${problemNumber} is already in use. Please try again.`);
        return;
      }

      const problem: Record<string, unknown> = {
        number: problemNumber,
        name: name.trim(),
        statement: statement.trim(),
        answer: answer.trim(),
        answerType,
        isChallenge: problemType === "challenge",
        exampleAnswer: problemType === "challenge" ? exampleAnswer.trim() : "",
        ...(symbolic || {}),
        ...(answerLimitOf(answerMaxLength) ? { answerMaxLength: answerLimitOf(answerMaxLength) } : {}),
        subtasks: parseSubtaskList(subtasks),
        difficulty,
        tags,
        hints: hints.map((hint) => hint.trim()).filter(Boolean),
        solverNames: [],
        solvers: 0,
        submissions: 0,
      };

      if (sourceMode === "manual") {
        problem.source = manualSource.trim();
        if (manualSourceLink.trim()) problem.sourcelink = manualSourceLink.trim();
      }

      if (sourceMode === "user") {
        const users = await getDocs(
          query(collection(db, "users"), where("nickname", "==", sourceNickname.trim()))
        );
        if (users.empty) {
          setError("No GADTAC user has that nickname.");
          return;
        }

        const sourceUser = users.docs[0];
        const sourceUserId = sourceUser.data().id || sourceUser.id;
        problem.source = `${sourceNickname.trim()} (GADTAC user)`;
        problem.sourcelink =
          userSourceLink.trim() ||
          `${window.location.origin}/profile/${sourceUserId}`;
      }

      await addDoc(collection(db, "problems"), problem);
      navigate(`/problems/${problemNumber}`);
    } catch (submissionError) {
      console.error("Error creating problem:", submissionError);
      setError("Problem creation failed. Check your administrator permission and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isAdmin === null) {
    return <Page>Checking administrator access...</Page>;
  }

  if (!isAdmin) {
    return <Page>Administrator access is required.</Page>;
  }

  return (
    <>
      <SideMenu />
      <Page>
        <Form onSubmit={handleSubmit}>
          <SettingsPanel>
          <PanelTitle>Create problem</PanelTitle>
          <Field>Problem name<Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field>Answer<Input value={answer} onChange={(e) => setAnswer(e.target.value)} required /></Field>
          <Field>
            Problem type
            <Select value={problemType} onChange={(e) => setProblemType(e.target.value as "problem" | "challenge")}>
              <option value="problem">Problem</option>
              <option value="challenge">Challenge</option>
            </Select>
          </Field>
          {problemType === "challenge" && (
            <Field>
              Example answer
              <ExampleAnswerArea
                value={exampleAnswer}
                onChange={(e) => setExampleAnswer(e.target.value)}
                placeholder="Shown to Challenge submitters..."
              />
            </Field>
          )}
          <Field>Answer type<Select value={answerType} onChange={(e) => setAnswerType(e.target.value as AnswerType)}>{answerTypes.map((type) => <option key={type} value={type}>{type === "expr" ? "Expression" : type === "eqn" ? "Equation" : type}</option>)}</Select></Field>
          {(answerType === "str" || symbolicKind(answerType)) && (
            <Field>Character limit<Input value={answerMaxLength} inputMode="numeric" onChange={(e) => setAnswerMaxLength(e.target.value.replace(/[^\d]/g, "").slice(0, 4))} placeholder="No limit" /></Field>
          )}
          {symbolicKind(answerType) && (
            <>
              <p style={{ margin: 0, color: "#9aa4af", fontSize: 13, lineHeight: 1.4 }}>
                {answerType === "eqn" ? "Form A=B, for example x^2+3x=0." : "Form A, for example x+2."} Tolerance is 10^{-3}.
              </p>
              <Field>Variables<Input value={latexVariables} onChange={(e) => setLatexVariables(e.target.value)} placeholder="x, y" required /></Field>
              <Field>Constants<Input value={latexConstants} onChange={(e) => setLatexConstants(e.target.value)} placeholder="pi=3.1415926535, e=2.71828182845" required /></Field>
            </>
          )}
          <Field>Subtasks<Input value={subtasks} onChange={(e) => setSubtasks(e.target.value)} placeholder="12, 13" /></Field>
          <Field>Difficulty<Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>{difficulties.map((value) => <option key={value} value={value}>{value}</option>)}</Select></Field>
          <ProblemTagsField tags={tags} onChange={setTags} />
          <div>
            <strong>Hints</strong>
            {hints.map((hint, index) => (
              <ButtonRow key={index} style={{ marginTop: 8 }}>
                <Input aria-label={`Hint ${index + 1}`} placeholder={`Hint ${index + 1}`} value={hint} onChange={(e) => updateHint(index, e.target.value)} />
                {hints.length > 1 && <SecondaryButton type="button" onClick={() => setHints((items) => items.filter((_, i) => i !== index))}>Remove</SecondaryButton>}
              </ButtonRow>
            ))}
            <SecondaryButton type="button" style={{ marginTop: 8 }} onClick={() => setHints((items) => [...items, ""])}>Add hint</SecondaryButton>
          </div>
          <div>
            <strong>Source attribution</strong>
            <SourceOptions>
              <label><input type="radio" checked={sourceMode === "omit"} onChange={() => setSourceMode("omit")} /> Omit source attribution</label>
              <label><input type="radio" checked={sourceMode === "manual"} onChange={() => setSourceMode("manual")} /> Enter source and link manually</label>
              <label><input type="radio" checked={sourceMode === "user"} onChange={() => setSourceMode("user")} /> Attribute a GADTAC user</label>
            </SourceOptions>
          </div>
          {sourceMode === "manual" && <><Field>Source<Input value={manualSource} onChange={(e) => setManualSource(e.target.value)} /></Field><Field>Source link (optional)<Input type="url" value={manualSourceLink} onChange={(e) => setManualSourceLink(e.target.value)} /></Field></>}
          {sourceMode === "user" && <>
            <Field>GADTAC user nickname<Input value={sourceNickname} onChange={(e) => setSourceNickname(e.target.value)} onBlur={fillUserProfileLink} /></Field>
            <Field>Source link (profile link is filled automatically; editable)<Input type="url" value={userSourceLink} onChange={(e) => setUserSourceLink(e.target.value)} /></Field>
          </>}
          {error && <Error>{error}</Error>}
          <Button type="submit" disabled={submitting}>{submitting ? "Creating..." : "Create problem"}</Button>
          </SettingsPanel>

          <StatementColumn>
            <EditorPanel>
              <PanelHeading>Statement</PanelHeading>
              <TextArea value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Write the problem statement in Markdown or LaTex..." required />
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
