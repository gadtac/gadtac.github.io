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
import { DIFFICULTY_COLORS } from "../game/difficulty";
import {
  DEFAULT_LATEX_CONSTANTS,
  LATEX_TOLERANCE,
  judgeLatexAnswer,
} from "../game/latex-answer";

const answerTypes = ["str", "dig3", "dig5", "dig7", "latex"] as const;
type AnswerType = (typeof answerTypes)[number];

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
  return answerTypes.includes(value as AnswerType) ? (value as AnswerType) : "str";
}

function isAnswerCorrect(
  data: { answer?: string; answerType?: string; latexVariables?: string[]; latexConstants?: Record<string, number>; latexTolerance?: number },
  submitted: string
) {
  const expected = stripPearlMarkers(data.answer || "").trim();
  const answerType = parseAnswerType(data.answerType);
  if (answerType === "latex") {
    return judgeLatexAnswer(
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
  const [latexVariables, setLatexVariables] = useState<string[]>([]);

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
        setContext(stripPearlMarkers(data.context || ""));
        setNumSolvers(data.numSolvers || 0);
        setNumSubmissions(data.numSubmissions || 0);
        setSavedAnswer(data.answer || "");
        setContest(contestID);
        setProblemScore(data.score || 0);
        setProblemPenalty(data.penalty || 0);
        setDifficulty(typeof data.difficulty === "string" ? data.difficulty : "0");
        setTags(normalizeProblemTags(data.tags));
        setAnswerType(loadedAnswerType);
        setLatexVariables(Array.isArray(data.latexVariables) ? data.latexVariables : []);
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
    if (answerType === "str" || answerType === "latex") {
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
    if (answerType === "str" || answerType === "latex") return userAnswer.trim();
    return digits.join("");
  };

  const handleSubmitAnswer = async () => {
    const submitted = getCurrentAnswer();
    if (submitted === "") {
      alert("Please enter an answer.");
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
    if (answerType === "str" || answerType === "latex") {
      return (
        <div>
          {answerType === "latex" && (
            <LatexHint>
              Enter an equivalent LaTeX expression. Variables:{" "}
              {latexVariables.join(", ") || "—"}. Tolerance 10^{-3}.
            </LatexHint>
          )}
          <AnswerInputContainer>
            <AnswerInput
              type="text"
              value={userAnswer}
              onChange={(event) => setUserAnswer(event.target.value)}
              placeholder={
                answerType === "latex" ? t("problems.answerLatex") : t("problems.answer")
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

      <ProblemHeader>{title}</ProblemHeader>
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
      {userID && problemData?.ownerId === userID && (
        <OwnerActions>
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
        </OwnerActions>
      )}

      <ProblemContent>
        <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}>
          {context}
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
