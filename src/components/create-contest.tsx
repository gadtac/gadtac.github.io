import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import { getUserDocument } from "../user-document";
import { isStaff, type GammaPerson } from "../game/gammas";
import { peopleFromDocs, peopleRef } from "../game/gamma-people";
import {
  CONTEST_ANSWER_TYPES,
  CONTEST_DIFFICULTIES,
  emptyContestProblem,
  type ContestAnswerType,
  type ContestJudgeMode,
  type ContestProblemDraft,
  type ContestTimingMode,
} from "../game/contest-spec";
import {
  LATEX_TOLERANCE,
  parseConstantMap,
  parseSymbolList,
  validateLatexSpec,
} from "../game/latex-answer";
import { ProblemTagsField } from "./problem-tags-field";
import { usePageTitle } from "../page-title";
import SideMenu from "./sidemenu";

const Page = styled.main`
  width: min(1600px, calc(100% - 36px));
  margin: 84px auto 32px;
  color: #e8edf2;
`;

const Heading = styled.h1`
  margin: 0 0 8px;
  color: #fff;
  font-size: 28px;
`;

const Note = styled.p`
  margin: 0 0 18px;
  color: #9aa4af;
  line-height: 1.5;
`;

const Settings = styled.section`
  display: grid;
  gap: 14px;
  margin-bottom: 18px;
  padding: 18px;
  background: #121212;
  border: 1px solid #2d3742;
  border-radius: 8px;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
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
  box-sizing: border-box;
`;

const Select = styled.select`
  width: 100%;
  padding: 10px;
  border: 1px solid #45515e;
  border-radius: 8px;
  background: #0b0f14;
  color: white;
  font: inherit;

  option {
    background: #151b22;
  }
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
  font-family: "Courier New", Courier, monospace;
`;

const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
`;

const Tab = styled.button<{ $active?: boolean }>`
  min-height: 36px;
  padding: 0 12px;
  color: ${({ $active }) => ($active ? "#fff" : "#c5d0db")};
  background: ${({ $active }) => ($active ? "#35516a" : "#1b2229")};
  border: 1px solid ${({ $active }) => ($active ? "#78a6ce" : "#3a4652")};
  border-radius: 8px;
  font: inherit;
  cursor: pointer;
`;

const Form = styled.form`
  display: grid;
  grid-template-columns: minmax(320px, 0.85fr) minmax(480px, 1.5fr);
  gap: 12px;
  min-height: 640px;

  @media (max-width: 980px) {
    grid-template-columns: 1fr;
  }
`;

const Panel = styled.section`
  min-width: 0;
  min-height: 0;
  padding: 18px;
  overflow: auto;
  background: #121212;
  border: 1px solid #2d3742;
  border-radius: 8px;
`;

const StatementColumn = styled.div`
  display: grid;
  grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  min-height: 0;
`;

const PreviewPanel = styled(Panel)`
  background: rgb(0, 57, 32);
`;

const PreviewContent = styled.div`
  white-space: pre-wrap;
  p {
    margin: 0 0 10px;
  }
`;

const ButtonRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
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
    opacity: 0.65;
    cursor: wait;
  }
`;

const Secondary = styled(Button)`
  background: #374151;
  color: white;
`;

const CancelLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  background: #374151;
  color: #fff;
  font-weight: 700;
  text-decoration: none;

  &:hover {
    background: #4b5563;
    color: #fff;
  }
`;

const ErrorText = styled.p`
  color: #ff8a8a;
`;

const Denied = styled.p`
  margin: 48px auto;
  max-width: 520px;
  color: #ffb4b4;
`;

function toDateTimeValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseNames(value: string) {
  return [...new Set(value.split(/[,\n;]/).map((name) => name.trim()).filter(Boolean))];
}

export default function CreateContest() {
  const { gammaId } = useParams<{ gammaId?: string }>();
  const navigate = useNavigate();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [hostName, setHostName] = useState("");
  const [name, setName] = useState("");
  usePageTitle(name, "Contest");
  const [startsAt, setStartsAt] = useState(toDateTimeValue(new Date(Date.now() + 3600_000)));
  const [endsAt, setEndsAt] = useState(toDateTimeValue(new Date(Date.now() + 5 * 3600_000)));
  const [reviewers, setReviewers] = useState("");
  const [writers, setWriters] = useState("");
  const [timingMode, setTimingMode] = useState<ContestTimingMode>("fixed");
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [minAccountAgeDays, setMinAccountAgeDays] = useState(0);
  const [problems, setProblems] = useState<ContestProblemDraft[]>([emptyContestProblem()]);
  const [active, setActive] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = problems[active] ?? problems[0];

  useEffect(() => {
    let alive = true;
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        if (alive) setAccess("denied");
        return;
      }
      try {
        const profile = await getUserDocument(user.uid);
        const data = profile?.data();
        const admin = data?.isAdmin === true || data?.nickname === "goto";
        const nickname =
          typeof data?.nickname === "string" && data.nickname.trim()
            ? data.nickname.trim()
            : user.displayName || "GADTAC";
        if (gammaId) {
          const gammaSnap = await getDoc(doc(db, "gammas", gammaId));
          if (!gammaSnap.exists()) {
            if (alive) setAccess("denied");
            return;
          }
          const peopleSnap = await getDocs(peopleRef(gammaId));
          const people = peopleFromDocs(peopleSnap.docs) as Record<string, GammaPerson>;
          if (!isStaff(people, user.uid) && gammaSnap.data().ownerUID !== user.uid) {
            if (alive) setAccess("denied");
            return;
          }
        } else if (!admin) {
          if (alive) setAccess("denied");
          return;
        }
        if (alive) {
          setHostName(nickname);
          setAccess("allowed");
        }
      } catch (loadError) {
        console.error(loadError);
        if (alive) setAccess("denied");
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [gammaId]);

  const updateProblem = (patch: Partial<ContestProblemDraft>) => {
    setProblems((currentProblems) =>
      currentProblems.map((problem, index) =>
        index === active ? { ...problem, ...patch } : problem
      )
    );
  };

  const validateProblem = (problem: ContestProblemDraft) => {
    if (!problem.title.trim() || !problem.context.trim() || !problem.answer.trim()) {
      return "Every problem needs a name, statement, and answer.";
    }
    const answer = problem.answer.trim();
    if (problem.answerType === "latex") {
      try {
        validateLatexSpec({
          expression: answer,
          variables: parseSymbolList(problem.latexVariables),
          constants: parseConstantMap(problem.latexConstants),
          tolerance: LATEX_TOLERANCE,
        });
      } catch (latexError) {
        return latexError instanceof Error ? latexError.message : "Invalid LaTeX settings.";
      }
    } else if (problem.answerType !== "str") {
      const digits = Number(problem.answerType.replace("dig", ""));
      if (!new RegExp(`^\\d{${digits}}$`).test(answer)) {
        return `A ${problem.answerType} answer must be exactly ${digits} digits.`;
      }
    }
    if (problem.judgeMode === "instant") {
      if (!Number.isFinite(problem.score) || problem.score <= 0 || problem.penalty < 0) {
        return "Instant judging needs a positive score and a non-negative penalty.";
      }
    } else if (
      !Number.isFinite(problem.correctScore) ||
      !Number.isFinite(problem.wrongScore)
    ) {
      return "Delayed judging needs scores for a correct and a wrong answer.";
    }
    return "";
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user || access !== "allowed" || saving) return;
    if (!name.trim()) {
      setError("Enter a contest name.");
      return;
    }
    const startDate = new Date(startsAt);
    const endDate = new Date(endsAt);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      setError("Choose a valid start and end time.");
      return;
    }
    if (timingMode === "personal" && (!durationMinutes || durationMinutes <= 0)) {
      setError("Personal contests need a positive time limit in minutes.");
      return;
    }
    if (problems.length === 0) {
      setError("Add at least one problem.");
      return;
    }
    for (const problem of problems) {
      const problemError = validateProblem(problem);
      if (problemError) {
        setError(problemError);
        return;
      }
    }

    setSaving(true);
    setError("");
    try {
      const contestRef = doc(collection(db, "contests"));
      const batch = writeBatch(db);
      const problemIds: string[] = [];
      const scores: string[] = [];

      problems.forEach((problem) => {
        const problemRef = doc(collection(db, "localProblems"));
        problemIds.push(problemRef.id);
        scores.push(problem.difficulty);
        const latexFields =
          problem.answerType === "latex"
            ? {
                latexVariables: parseSymbolList(problem.latexVariables),
                latexConstants: parseConstantMap(problem.latexConstants),
                latexTolerance: LATEX_TOLERANCE,
              }
            : {};
        batch.set(problemRef, {
          title: problem.title.trim(),
          context: problem.context.trim(),
          answer: problem.answer.trim(),
          answerType: problem.answerType,
          ...latexFields,
          difficulty: problem.difficulty,
          tags: problem.tags,
          hints: problem.hints.map((hint) => hint.trim()).filter(Boolean),
          ownerId: user.uid,
          allowUseInProblemSets: false,
          contest: contestRef.id,
          instantJudge: problem.judgeMode === "instant",
          score: problem.score,
          penalty: problem.penalty,
          correctScore: problem.correctScore,
          wrongScore: problem.wrongScore,
          delayedResults: {},
          solvers: [],
          numSolvers: 0,
          numSubmissions: 0,
          timestamp: serverTimestamp(),
        });
      });

      batch.set(contestRef, {
        name: name.trim(),
        host: hostName.trim() || "GADTAC",
        startedOn: Timestamp.fromDate(startDate),
        endingAt: Timestamp.fromDate(endDate),
        startDate: startDate.toISOString(),
        problemReviewers: parseNames(reviewers),
        problemWriters: parseNames(writers),
        problems: problemIds,
        scores,
        registered: [],
        sessions: {},
        instantJudge: problems.every((problem) => problem.judgeMode === "instant"),
        timingMode,
        durationMinutes: timingMode === "personal" ? durationMinutes : 0,
        minAccountAgeDays: gammaId ? 0 : Math.max(0, Math.floor(minAccountAgeDays) || 0),
        minGammaMembershipDays: gammaId ? Math.max(0, Math.floor(minAccountAgeDays) || 0) : 0,
        gammaId: gammaId || null,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      navigate(gammaId ? `/gammas/${gammaId}` : "/contests");
    } catch (saveError) {
      console.error(saveError);
      setError(saveError instanceof Error ? saveError.message : "Could not create the contest.");
    } finally {
      setSaving(false);
    }
  };

  if (access === "checking") {
    return (
      <>
        <SideMenu />
        <Page>
          <Note>Checking access…</Note>
        </Page>
      </>
    );
  }

  if (access === "denied") {
    return (
      <>
        <SideMenu />
        <Page>
          <Denied>
            {gammaId
              ? "Only this Gamma's owner or managers can host a Gamma contest."
              : "Only administrators can create a GADTAC contest."}
          </Denied>
        </Page>
      </>
    );
  }

  return (
    <>
      <SideMenu />
      <Page>
        <Heading>{gammaId ? "Host a Gamma contest" : "Create contest"}</Heading>
        <Note>
          Every problem is typed by hand, the same way as Create a GADTAC Problem. Existing notes
          and local problems cannot be imported.
        </Note>

        <Settings>
          <Grid>
            <Field>
              Contest name
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field>
              Host name
              <Input value={hostName} onChange={(event) => setHostName(event.target.value)} />
            </Field>
            <Field>
              Starts
              <Input
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </Field>
            <Field>
              Ends
              <Input
                type="datetime-local"
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
              />
            </Field>
            <Field>
              Timing
              <Select
                value={timingMode}
                onChange={(event) => setTimingMode(event.target.value as ContestTimingMode)}
              >
                <option value="fixed">Everyone shares the start–end window</option>
                <option value="personal">Each person gets T minutes inside the window</option>
              </Select>
            </Field>
            {timingMode === "personal" ? (
              <Field>
                Personal time (minutes)
                <Input
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(Number(event.target.value))}
                />
              </Field>
            ) : null}
            <Field>
              {gammaId ? "Minimum days in this Gamma" : "Minimum account age (days)"}
              <Input
                type="number"
                min={0}
                value={minAccountAgeDays}
                onChange={(event) => setMinAccountAgeDays(Number(event.target.value))}
              />
            </Field>
            <Field>
              Reviewers
              <Input value={reviewers} onChange={(event) => setReviewers(event.target.value)} />
            </Field>
            <Field>
              Writers
              <Input value={writers} onChange={(event) => setWriters(event.target.value)} />
            </Field>
          </Grid>
        </Settings>

        <Tabs>
          {problems.map((problem, index) => (
            <Tab
              key={problem.key}
              type="button"
              $active={index === active}
              onClick={() => setActive(index)}
            >
              {(problem.title.trim() || `Problem ${index + 1}`) +
                (problem.judgeMode === "delayed" ? " · delayed" : " · live")}
            </Tab>
          ))}
          <Tab
            type="button"
            onClick={() => {
              setProblems((currentProblems) => [...currentProblems, emptyContestProblem()]);
              setActive(problems.length);
            }}
          >
            + Add problem
          </Tab>
        </Tabs>

        {current ? (
          <Form onSubmit={handleSubmit}>
            <Panel>
              <Field>
                Problem name
                <Input
                  value={current.title}
                  onChange={(event) => updateProblem({ title: event.target.value })}
                />
              </Field>
              <Field>
                Answer
                <Input
                  value={current.answer}
                  onChange={(event) => updateProblem({ answer: event.target.value })}
                />
              </Field>
              <Field>
                Answer type
                <Select
                  value={current.answerType}
                  onChange={(event) =>
                    updateProblem({ answerType: event.target.value as ContestAnswerType })
                  }
                >
                  {CONTEST_ANSWER_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              {current.answerType === "latex" ? (
                <>
                  <Field>
                    Variables
                    <Input
                      value={current.latexVariables}
                      onChange={(event) => updateProblem({ latexVariables: event.target.value })}
                    />
                  </Field>
                  <Field>
                    Constants
                    <Input
                      value={current.latexConstants}
                      onChange={(event) => updateProblem({ latexConstants: event.target.value })}
                    />
                  </Field>
                </>
              ) : null}
              <Field>
                Difficulty
                <Select
                  value={current.difficulty}
                  onChange={(event) => updateProblem({ difficulty: event.target.value })}
                >
                  {CONTEST_DIFFICULTIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </Field>
              <ProblemTagsField
                tags={current.tags}
                onChange={(tags) => updateProblem({ tags })}
              />
              <Field>
                Judging
                <Select
                  value={current.judgeMode}
                  onChange={(event) =>
                    updateProblem({ judgeMode: event.target.value as ContestJudgeMode })
                  }
                >
                  <option value="instant">Instant verdict</option>
                  <option value="delayed">Grade after the contest</option>
                </Select>
              </Field>
              {current.judgeMode === "instant" ? (
                <Grid>
                  <Field>
                    Score
                    <Input
                      type="number"
                      value={current.score}
                      onChange={(event) => updateProblem({ score: Number(event.target.value) })}
                    />
                  </Field>
                  <Field>
                    Penalty
                    <Input
                      type="number"
                      value={current.penalty}
                      onChange={(event) => updateProblem({ penalty: Number(event.target.value) })}
                    />
                  </Field>
                </Grid>
              ) : (
                <Grid>
                  <Field>
                    Points if correct
                    <Input
                      type="number"
                      value={current.correctScore}
                      onChange={(event) =>
                        updateProblem({ correctScore: Number(event.target.value) })
                      }
                    />
                  </Field>
                  <Field>
                    Points if wrong
                    <Input
                      type="number"
                      value={current.wrongScore}
                      onChange={(event) =>
                        updateProblem({ wrongScore: Number(event.target.value) })
                      }
                    />
                  </Field>
                </Grid>
              )}
              {problems.length > 1 ? (
                <Secondary
                  type="button"
                  onClick={() => {
                    setProblems((currentProblems) =>
                      currentProblems.filter((_, index) => index !== active)
                    );
                    setActive((index) => Math.max(0, index - 1));
                  }}
                >
                  Remove this problem
                </Secondary>
              ) : null}
            </Panel>
            <StatementColumn>
              <Panel>
                <strong>Statement</strong>
                <TextArea
                  value={current.context}
                  onChange={(event) => updateProblem({ context: event.target.value })}
                  placeholder="Write the problem statement in Markdown or LaTeX..."
                />
              </Panel>
              <PreviewPanel>
                <strong>Preview</strong>
                <PreviewContent>
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {current.context || "Statement preview"}
                  </ReactMarkdown>
                </PreviewContent>
              </PreviewPanel>
            </StatementColumn>
            <div style={{ gridColumn: "1 / -1" }}>
              {error ? <ErrorText>{error}</ErrorText> : null}
              <ButtonRow>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Create contest"}
                </Button>
                <CancelLink to={gammaId ? `/gammas/${gammaId}` : "/admin"}>Cancel</CancelLink>
              </ButtonRow>
            </div>
          </Form>
        ) : null}
      </Page>
    </>
  );
}
