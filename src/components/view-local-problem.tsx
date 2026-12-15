import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { db } from "../firebase";
import { deleteDoc, doc, getDoc, updateDoc, arrayUnion } from "firebase/firestore";
import {
  contestTimeLeftMs,
  delayedResultForUser,
  problemIsInstant,
  scoreDeltaForAttempt,
} from "../game/contest-spec";
import SideMenu from "./sidemenu";
import Challenge from "./challenge";
import { stripPearlMarkers } from "./editor-settings-modal";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import { normalizeProblemTags } from "../game/problem-tags";
import { NotebookPageBar } from "./portfolio-body";
import { DIFFICULTY_COLORS } from "../game/difficulty";
import {
  DEFAULT_LATEX_CONSTANTS,
  LATEX_TOLERANCE,
  judgeSymbolicAnswer,
  symbolicKind,
} from "../game/latex-answer";
import {
  answerLimitOf,
  exceedsAnswerLimit,
  isTextAnswer,
  normalizeAnswerKind,
  subtaskListOf,
  type AnswerKind,
} from "../game/answer-kind";
import { ProblemBoardLink, ProblemHints, SolverDifficultyVote, SubtaskBadge } from "./problem-board";

type AnswerType = AnswerKind;

const CourseReturnBar = styled(Link)`
  position: sticky;
  top: 72px;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  margin: 72px auto -60px;
  padding: 8px 12px;
  color: #dce8f3;
  background: #18212a;
  border: 1px solid #394a59;
  border-radius: 8px;
  text-decoration: none;
  font-size: 14px;

  &:hover {
    color: #fff;
    border-color: #78a6ce;
  }
`;

const CenteredWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px;
  max-width: 800px;
  margin-left: auto;
  margin-right: auto;
  position: relative;
  min-height: 100vh;
`;

const ProblemHeader = styled.h1`
  text-align: center;
  font-size: 2.5rem;
  font-weight: bold;
  margin-top: 100px;
  margin-bottom: 20px;
`;

const ProblemContent = styled.div`
  text-align: center;
  font-size: 1.25rem;
  width: 100%;
  margin-bottom: 30px;
`;

const DifficultyLine = styled.p`
  margin: -4px 0 20px;
  color: #9aa4af;
  font-size: 0.95rem;
`;

const ProblemStatsLine = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin: -12px 0 20px;
  color: #9aa4af;
  font-size: 0.9rem;
`;

const DifficultyMark = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-weight: 800;
`;

const ProblemTags = styled.div`
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: -8px 0 20px;
`;

const ProblemTag = styled.span`
  padding: 5px 10px;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  font-size: 0.85rem;
`;

const OwnerActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 0 0 16px;
`;

const DeleteButton = styled.button`
  display: inline-block;
  padding: 8px 14px;
  border: 0;
  border-radius: 999px;
  background: #7a1f1f;
  color: #fff;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background: #9b2c2c;
  }
`;

const AnswerInputContainer = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 10px;
  margin-bottom: 30px;
  width: 100%;
`;

const AnswerInput = styled.input`
  padding: 10px 20px;
  font-size: 16px;
  width: 200px;
  height: 40px;
  border: 1px solid #ccc;
  border-radius: 4px;
  text-align: center;
  line-height: 20px;
  box-sizing: border-box;
  margin: 0;
  vertical-align: middle;
`;

const SubmitButton = styled.button`
  padding: 10px 20px;
  font-size: 16px;
  height: 40px;
  background-color: #3498db;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  line-height: 20px;
  position: relative;
  top: -1px;

  &:hover {
    background-color: #2980b9;
  }
`;

const DigitInputContainer = styled.div`
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  margin-bottom: 20px;
`;

const DigitInputBox = styled.div`
  width: 60px;
  height: 80px;
  border: 2px solid #ccc;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32px;
  font-weight: bold;
  cursor: pointer;
  user-select: none;

  &:hover {
    border-color: #4caf50;
  }
`;

const DigitSubmitButton = styled.button`
  width: 80px;
  height: 80px;
  background-color: #4caf50;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 32px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    background-color: #45a049;
  }
`;

const ShowAnswerButton = styled.button`
  padding: 8px 16px;
  font-size: 16px;
  background-color: #9c27b0;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  margin: 20px 0;
`;

const LatexHint = styled.p`
  color: #9aa4af;
  font-size: 13px;
  margin: 0 0 8px;
  text-align: center;
`;

interface ProblemData {
  title: string;
  context: string;
  numSolvers?: number;
  numSubmissions?: number;
  answer: string;
  contest?: string;
  score: number;
  penalty: number;
  solvers?: string[];
  difficulty?: string;
  tags?: unknown;
  answerType?: string;
  latexVariables?: string[];
  latexConstants?: Record<string, number>;
  latexTolerance?: number;
  pages?: string[];
  answerMaxLength?: number;
  hints?: string[];
  subtasks?: unknown;
  acceptDifficultyVotes?: boolean;
  ownerId?: string;
  isPublic?: boolean;
  linkAccess?: boolean;
  allowUseInProblemSets?: boolean;
  readers?: string[];
  coursePublicAccess?: boolean;
  courseLinkAccess?: boolean;
  courseReaders?: string[];
  isChallenge?: boolean;
  exampleAnswer?: string;
}

interface ScorePenaltyBoxProps {
  hasSolved: boolean;
}

const ScorePenaltyBox = styled.div<ScorePenaltyBoxProps>`
  position: absolute;
  top: 88px;
  left: 15px;
  color: white;
  background-color: ${(props) => (props.hasSolved ? "#004d00" : "rgb(0, 50, 100)")};
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13px;
  box-shadow: ${(props) =>
    props.hasSolved ? "0 4px 6px rgba(0, 100, 0, 0.7)" : "0 2px 4px rgba(50, 100, 155, 0.42)"};
  z-index: 5;

  p {
    margin: 3px 0;
  }
`;

function parseAnswerType(value: unknown): AnswerType {
  return normalizeAnswerKind(value);
}

function isAnswerCorrect(
  data: { answer?: string; answerType?: string; latexVariables?: string[]; latexConstants?: Record<string, number>; latexTolerance?: number; answerMaxLength?: number },
  submitted: string
) {
  if (exceedsAnswerLimit(submitted, data.answerMaxLength)) return false;
  const expected = stripPearlMarkers(data.answer || "").trim();
  const answerType = parseAnswerType(data.answerType);
  if (symbolicKind(answerType)) {
    return judgeSymbolicAnswer(
      answerType,
      {
        expression: expected,
        variables: data.latexVariables || [],
        constants: data.latexConstants || DEFAULT_LATEX_CONSTANTS,
        tolerance: data.latexTolerance ?? LATEX_TOLERANCE,
      },
      submitted
    ).correct;
  }
  return expected === submitted;
}

export default function ViewProblem() {
  const { problemID } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();
  const courseId = searchParams.get("course");
  const courseStep = searchParams.get("step");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);
  const [userID, setUserID] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [title, setTitle] = useState("");
  usePageTitle(title);
  const [context, setContext] = useState("");
  const [pages, setPages] = useState<string[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [numSolvers, setNumSolvers] = useState(0);
  const [numSubmissions, setNumSubmissions] = useState(0);
  const [savedAnswer, setSavedAnswer] = useState("");
  const [userAnswer, setUserAnswer] = useState("");
  const [digits, setDigits] = useState<number[]>([]);
  const [contest, setContest] = useState("");
  const [problemScore, setProblemScore] = useState(0);
  const [problemPenalty, setProblemPenalty] = useState(0);
  const [hasSolved, setHasSolved] = useState(false);
  const [problemData, setProblemData] = useState<ProblemData | undefined>(undefined);
  const [difficulty, setDifficulty] = useState("0");
  const [tags, setTags] = useState<string[]>([]);
  const [answerType, setAnswerType] = useState<AnswerType>("str");
  const [answerMaxLength, setAnswerMaxLength] = useState<number | null>(null);
  const [latexVariables, setLatexVariables] = useState<string[]>([]);
  const [hints, setHints] = useState<string[]>([]);
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [acceptDifficultyVotes, setAcceptDifficultyVotes] = useState(false);

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUserID(user ? user.uid : null);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchProblem = async () => {
      if (!problemID || !authReady) return;
      setLoading(true);
      setNotFound(false);
      try {
        const problemRef = doc(db, "localProblems", problemID);
        const problemSnap = await getDoc(problemRef);

        if (!problemSnap.exists()) {
          setNotFound(true);
          return;
        }

        const data = problemSnap.data() as ProblemData;
        const readerIds = Array.isArray(data.readers) ? data.readers : [];
        const courseReaderIds = Array.isArray(data.courseReaders)
          ? data.courseReaders
          : [];
        if (
          data.isPublic !== true &&
          data.linkAccess !== true &&
          data.coursePublicAccess !== true &&
          data.courseLinkAccess !== true &&
          data.allowUseInProblemSets !== true &&
          data.ownerId !== userID &&
          !readerIds.includes(userID ?? "") &&
          !courseReaderIds.includes(userID ?? "")
        ) {
          setNotFound(true);
          return;
        }
        const missingFields: {
          numSolvers?: number;
          numSubmissions?: number;
          solvers?: string[];
        } = {};
        if (data.numSolvers === undefined) missingFields.numSolvers = 0;
        if (data.numSubmissions === undefined) missingFields.numSubmissions = 0;
        if (data.solvers === undefined) missingFields.solvers = [];

        if (Object.keys(missingFields).length > 0) {
          await updateDoc(problemRef, missingFields);
          if (missingFields.numSolvers !== undefined) data.numSolvers = 0;
          if (missingFields.numSubmissions !== undefined) data.numSubmissions = 0;
          if (missingFields.solvers !== undefined) data.solvers = [];
        }

        setProblemData(data);

        const contestID = data.contest || "";
        const loadedAnswerType = parseAnswerType(data.answerType);

        setTitle(data.title || "Untitled Problem");
        const loadedPages = (
          Array.isArray(data.pages)
            ? data.pages.filter((page: unknown): page is string => typeof page === "string")
            : []
        );
        const statement =
          loadedPages.length > 0 ? loadedPages : [typeof data.context === "string" ? data.context : ""];
        setPages(statement.map((page) => stripPearlMarkers(page)));
        setPageIndex(0);
        setContext(stripPearlMarkers(statement[0] || ""));
        setNumSolvers(data.numSolvers || 0);
        setNumSubmissions(data.numSubmissions || 0);
        setSavedAnswer(data.answer || "");
        setContest(contestID);
        setProblemScore(data.score || 0);
        setProblemPenalty(data.penalty || 0);
        const loadedDifficulty = typeof data.difficulty === "string" ? data.difficulty : "0";
        setDifficulty(loadedDifficulty);
        setTags(normalizeProblemTags(data.tags));
        setAnswerType(loadedAnswerType);
        setAnswerMaxLength(answerLimitOf(data.answerMaxLength));
        setLatexVariables(Array.isArray(data.latexVariables) ? data.latexVariables : []);
        setHints(Array.isArray(data.hints) ? data.hints.filter((hint: unknown): hint is string => typeof hint === "string") : []);
        setSubtasks(subtaskListOf(data.subtasks));
        setAcceptDifficultyVotes(
          loadedDifficulty.trim() === "" && data.acceptDifficultyVotes !== false
        );
        setUserAnswer("");

        if (contestID) {
          const contestRef = doc(db, "contests", contestID);
          const contestSnap = await getDoc(contestRef);

          if (contestSnap.exists()) {
            const contestData = contestSnap.data();
            const contestEndTime = contestData.endingAt?.toDate();
            if (contestEndTime && new Date() > contestEndTime) {
              setIsRegistered(true);
              setContest("");
            } else if (userID) {
              const registered = contestData.registered || [];
              const isUserRegistered = registered.some((entry: { id: string }) => entry.id === userID);
              setIsRegistered(isUserRegistered);
            } else {
              setIsRegistered(false);
            }
          }
        } else {
          setIsRegistered(true);
        }

        if (userID) {
          const solvers: string[] = data.solvers || [];
          setHasSolved(solvers.includes(userID));
        } else {
          setHasSolved(false);
        }
      } catch (error) {
        console.error("Error loading problem:", error);
        alert("Error loading problem.");
      } finally {
        setLoading(false);
      }
    };

    fetchProblem();
  }, [authReady, problemID, userID]);

  useEffect(() => {
    if (isTextAnswer(answerType)) {
      setDigits([]);
      return;
    }
    const digitCount = Number(answerType.replace("dig", "")) || 0;
    setDigits(Array(digitCount).fill(0));
  }, [answerType]);

  const handleDigitChange = useCallback((index: number, increment: number) => {
    setDigits((prev) => {
      const next = [...prev];
      next[index] = (next[index] + increment + 10) % 10;
      return next;
    });
  }, []);

  const getCurrentAnswer = () => {
    if (isTextAnswer(answerType)) return userAnswer.trim();
    return digits.join("");
  };

  const handleSubmitAnswer = async () => {
    const submitted = getCurrentAnswer();
    if (submitted === "") {
      alert("Please enter an answer.");
      return;
    }
    if (exceedsAnswerLimit(submitted, answerMaxLength)) {
      alert(t("answer.tooLong"));
      return;
    }

    if (!problemID || !userID) {
      alert("Please log in.");
      return;
    }

    try {
      const problemRef = doc(db, "localProblems", problemID);
      const problemSnap = await getDoc(problemRef);

      if (!problemSnap.exists()) return;

      const currentData = problemSnap.data();
      const isCorrect = isAnswerCorrect(currentData, submitted);
      const solvers: string[] = currentData.solvers || [];
      const isAlreadySolved = solvers.includes(userID);

      if (!contest) {
        if (isCorrect && !isAlreadySolved) {
          await updateDoc(problemRef, {
            solvers: arrayUnion(userID),
            numSolvers: (currentData.numSolvers || 0) + 1,
            numSubmissions: (currentData.numSubmissions || 0) + 1,
          });

          setNumSolvers((prev) => prev + 1);
          setNumSubmissions((prev) => prev + 1);
          setHasSolved(true);
        } else {
          await updateDoc(problemRef, {
            numSubmissions: (currentData.numSubmissions || 0) + 1,
          });

          setNumSubmissions((prev) => prev + 1);
        }

        alert(
          isCorrect
            ? isAlreadySolved
              ? "✅ Correct! (Already solved)"
              : "✅ Correct!"
            : "❌ Incorrect!"
        );

        setUserAnswer("");
        return;
      }

      if (isRegistered) {
        const contestRef = doc(db, "contests", contest);
        const contestSnap = await getDoc(contestRef);

        if (!contestSnap.exists()) return;

        const contestData = contestSnap.data();
        if (contestTimeLeftMs(contestData, userID) <= 0) {
          alert("Contest time is over.");
          return;
        }
        const instant = problemIsInstant(contestData, currentData);
        const scoreDelta = scoreDeltaForAttempt(contestData, currentData, isCorrect);

        if (!instant) {
          if (delayedResultForUser(currentData, userID)) {
            alert("Already submitted.");
            return;
          }
          await updateDoc(problemRef, {
            numSubmissions: (currentData.numSubmissions || 0) + 1,
            [`delayedResults.${userID}`]: { correct: isCorrect, delta: scoreDelta },
          });
          setNumSubmissions((prev) => prev + 1);
          alert("Submitted.");
          setUserAnswer("");
          return;
        }

        if (isAlreadySolved) {
          alert("✅ Correct! (Already solved)");
          return;
        }

        if (isCorrect) {
          await updateDoc(problemRef, {
            solvers: arrayUnion(userID),
            numSolvers: (currentData.numSolvers || 0) + 1,
            numSubmissions: (currentData.numSubmissions || 0) + 1,
          });

          setNumSolvers((prev) => prev + 1);
          setHasSolved(true);
        } else {
          await updateDoc(problemRef, {
            numSubmissions: (currentData.numSubmissions || 0) + 1,
          });
        }

        setNumSubmissions((prev) => prev + 1);

        const registered: { id: string; score: number }[] = contestData.registered || [];
        const updatedRegistered = registered.map((entry) => {
          if (entry.id === userID) {
            return {
              id: entry.id,
              score: entry.score + scoreDelta,
            };
          }
          return entry;
        });

        await updateDoc(contestRef, {
          registered: updatedRegistered,
        });

        alert(isCorrect ? "✅ Correct!" : "❌ Incorrect!");
        setUserAnswer("");
      }
    } catch (error) {
      console.error("Error submitting answer:", error);
      alert("Error submitting answer.");
    }
  };

  const renderAnswerInput = () => {
    if (isTextAnswer(answerType)) {
      return (
        <div>
          {symbolicKind(answerType) && (
            <LatexHint>
              {answerType === "eqn" ? t("answer.eqnHelp") : t("answer.exprHelp")}{" "}
              {t("answer.variables")}: {latexVariables.join(", ") || "—"}.
            </LatexHint>
          )}
          <AnswerInputContainer>
            <AnswerInput
              type="text"
              value={userAnswer}
              maxLength={answerMaxLength ?? undefined}
              onChange={(event) => setUserAnswer(event.target.value)}
              placeholder={
                answerType === "eqn" ? "x^2+3x=0" : answerType === "expr" ? "x+2" : t("problems.answer")
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleSubmitAnswer();
              }}
            />
            <SubmitButton onClick={() => void handleSubmitAnswer()}>
              <span>🚀</span> {t("problems.submit")}
            </SubmitButton>
          </AnswerInputContainer>
        </div>
      );
    }

    return (
      <div
        onWheel={(event) => event.preventDefault()}
        style={{ overflow: "hidden", touchAction: "none", overscrollBehavior: "none" }}
      >
        <AnswerInputContainer
          className="digit-input-container"
          style={{ overflow: "hidden", touchAction: "none", overscrollBehavior: "none" }}
        >
          <DigitInputContainer>
            {digits.map((digit, index) => (
              <DigitInputBox
                key={index}
                onClick={() => handleDigitChange(index, 1)}
                onWheel={(event) => {
                  event.preventDefault();
                  if (event.ctrlKey) {
                    handleDigitChange(index, event.deltaY > 0 ? -1 : 1);
                  }
                }}
                style={{ touchAction: "none", overscrollBehavior: "contain" }}
              >
                {digit}
              </DigitInputBox>
            ))}
            <DigitSubmitButton onClick={() => void handleSubmitAnswer()}>🚀</DigitSubmitButton>
          </DigitInputContainer>
        </AnswerInputContainer>
      </div>
    );
  };

  if (loading) {
    return <CenteredWrapper>{t("common.loading")}</CenteredWrapper>;
  }

  if (notFound) {
    return <CenteredWrapper>{t("problems.notFound")}</CenteredWrapper>;
  }

  if (!(isRegistered || contest !== "")) {
    return null;
  }

  return (
    <CenteredWrapper
      style={{ backgroundColor: contest && hasSolved ? "#0d241f" : undefined }}
    >
      <SideMenu />
      {courseId ? (
        <CourseReturnBar
          to={`/courses/${encodeURIComponent(courseId)}${courseStep != null ? `?step=${encodeURIComponent(courseStep)}` : ""}`}
        >
          ← {t("courses.back")}
        </CourseReturnBar>
      ) : null}
      {problemData?.contest && (
        <ScorePenaltyBox hasSolved={hasSolved}>
          <p>🏆 Score: {problemScore}</p>
          <p>⛔ Penalty: {problemPenalty}</p>
        </ScorePenaltyBox>
      )}

      <ProblemHeader>
        {title}
        {subtasks.length > 0 ? <SubtaskBadge>{t("problems.subtask")}</SubtaskBadge> : null}
      </ProblemHeader>
      <DifficultyLine>
        {t("problems.difficulty")}{" "}
        <DifficultyMark $color={DIFFICULTY_COLORS[difficulty] || "#fff"}>
          {difficulty}
        </DifficultyMark>
      </DifficultyLine>
      <ProblemStatsLine>
        <span>
          {numSolvers} {t("problems.solved")}
        </span>
        <span>
          {numSubmissions} {t("problems.submissions")}
        </span>
      </ProblemStatsLine>
      {tags.length > 0 && (
        <ProblemTags aria-label={t("problems.tags")}>
          {tags.map((tag) => (
            <ProblemTag key={tag}>{tag}</ProblemTag>
          ))}
        </ProblemTags>
      )}
      <OwnerActions>
        {problemID ? <ProblemBoardLink to={`/view-local-problem/${encodeURIComponent(problemID)}/board`} /> : null}
        {userID && problemData?.ownerId === userID && (
          <DeleteButton
            type="button"
            onClick={() => {
              if (!problemID) return;
              if (problemData.contest) {
                alert("Contest problems cannot be deleted.");
                return;
              }
              if (!window.confirm(t("problems.deleteConfirm"))) return;
              void deleteDoc(doc(db, "localProblems", problemID))
                .then(() => navigate("/notes"))
                .catch((deleteError) => {
                  console.error(deleteError);
                  alert(deleteError instanceof Error ? deleteError.message : "Could not delete the problem.");
                });
            }}
          >
            {t("problems.delete")}
          </DeleteButton>
        )}
      </OwnerActions>
      <ProblemHints
        hints={hints}
        solved={hasSolved}
        storageKey={problemID ? `gadtac-local-hints:${problemID}` : undefined}
      />
      {problemID ? (
        <SolverDifficultyVote
          collectionName="localProblems"
          problemId={problemID}
          enabled={acceptDifficultyVotes}
          solved={hasSolved}
        />
      ) : null}

      <ProblemContent>
        {pages.length > 1 ? (
          <NotebookPageBar
            pageIndex={pageIndex}
            pageCount={pages.length}
            readOnly
            onPrev={() => setPageIndex((current) => Math.max(0, current - 1))}
            onNext={() => setPageIndex((current) => Math.min(pages.length - 1, current + 1))}
            onGoToPage={(index) =>
              setPageIndex(Math.min(Math.max(0, index), Math.max(0, pages.length - 1)))
            }
            onSetPageCount={() => undefined}
            onAdd={() => undefined}
            onDelete={() => undefined}
          />
        ) : null}
        <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}>
          {pages[pageIndex] || context}
        </ReactMarkdown>
      </ProblemContent>

      {renderAnswerInput()}

      {hasSolved && (
        <ShowAnswerButton onClick={() => alert(`Answer: ${savedAnswer}`)}>
          {t("problems.showAnswer")}
        </ShowAnswerButton>
      )}
      {problemData?.isChallenge && problemID && (
        <Challenge
          resourceCollection="localProblems"
          resourceId={problemID}
          embedded
          canViewExampleAnswer={hasSolved}
        />
      )}
    </CenteredWrapper>
  );
}
