import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, query, where, getDocs, getDoc, doc, updateDoc, arrayUnion, increment, Timestamp, runTransaction, addDoc, onSnapshot, setDoc, deleteDoc, limit } from 'firebase/firestore';
import { buildSolveReward } from '../game/economy';
import { db } from '../firebase';
import ReactMarkdown from './gadtac-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import "katex/dist/katex.min.css";
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth } from '../firebase';
import styled from 'styled-components';
import SideMenu from './sidemenu';
import { parseAttachments, type Attachment } from '../game/attachments';
import { normalizeProblemTags } from '../game/problem-tags';
import { AttachmentList } from './attachments';
import {
  DEFAULT_LATEX_CONSTANTS,
  LATEX_TOLERANCE,
  judgeSymbolicAnswer,
  symbolicKind,
} from '../game/latex-answer';
import { exceedsAnswerLimit, isTextAnswer, subtaskListOf } from '../game/answer-kind';
import { ProblemBoardLink, SubtaskBadge } from './problem-board';
import {
  DIFFICULTY_COLORS,
  DIFFICULTY_VOTES,
  communityDifficultyFromVotes,
  displayDifficulty,
  isDifficultyVote,
  type DifficultyVote,
} from '../game/difficulty';
import { ensureUserDocumentAtUid, getUserDocument, userDocumentRef } from '../user-document';
import { syncUserProgress } from '../game/user-progress';
import { RatedNickname } from './rated-nickname';
import { isNamelessScholarName } from '../game/nameless-scholar';
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import Challenge from "./challenge";

const MAX_VOTE_COMMENT = 2000;

type DifficultyContribution = {
  uid: string;
  nickname: string;
  vote: DifficultyVote;
  comment: string;
  votedAt: string;
};

type ProblemData = {
  number: number;
  name: string;
  statement: string;
  answer: string;
  difficulty?: string;  // Add this line
  solvers?: number;
  submissions?: number;
  answerType?: 'str' | 'dig3' | 'dig5' | 'dig7' | 'latex' | 'expr' | 'eqn';
  answerMaxLength?: number;
  latexVariables?: string[];
  latexConstants?: Record<string, number>;
  latexTolerance?: number;
  subtasks?: string[];
  hints?: string[];
  tags?: string[];
  source?: string;
  sourcelink?: string;
  creator?: string;
  creatorUID?: string;
  attachments?: Attachment[];
  communityDifficulty?: string;
  difficultyVoteCount?: number;
  isChallenge?: boolean;
  exampleAnswer?: string;
};
type UserData = {
  id: string;
  coins?: number;
  rating?: number;
  solvedProblems?: number[];
  solveMap?: Record<string, number>;
  unlockedHints?: {
    [problemNumber: number]: number[];
  };
  hearts?: number;
  returnHeart?: (Date | Timestamp)[];
  streak?: number;
};

const HEART_RECOVERY_MINUTES = 30;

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

  html[data-widget-view="true"] & {
    min-height: 100%;
    padding: 8px;
  }
`;

const ProblemHeader = styled.h1`
  text-align: center;
  font-size: 2.5rem;
  font-weight: bold;
  margin-top: 100px;
  margin-bottom: 20px;

  html[data-widget-view="true"] & {
    margin-top: 12px;
    font-size: 1.7rem;
  }
`;
const ProblemContent = styled.div`
  text-align: center;
  font-size: 1.25rem;
  font-family: var(--gadtac-reading-font, inherit);
  width: 100%;
  margin-bottom: 30px;
`;
const Source = styled.p`
  align-self: flex-end;
  margin: auto 0 20px;
  color: #777;
  font-size: 0.9rem;

  a {
    color: inherit;
    text-decoration: underline;
  }
`;

const CreatorLine = styled.p`
  margin: -8px 0 24px;
  color: #9aa4af;
  font-size: 0.95rem;

  a {
    color: #1d9bf0;
    text-decoration: none;
    font-weight: 700;
  }
`;

const UnofficialNotice = styled.p`
  margin-top: 36px;
  padding-top: 16px;
  border-top: 1px solid #333;
  color: #888;
  font-size: 0.9rem;
  line-height: 1.5;
  text-align: center;
  width: 100%;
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

const ContributeBox = styled.section`
  width: 100%;
  margin: 8px 0 24px;
  padding: 16px;
  border: 1px solid #2e2e2e;
  border-radius: 14px;
  background: #161616;
  text-align: center;
`;

const ContributeTitle = styled.h2`
  margin: 0 0 6px;
  font-size: 18px;
`;

const ContributeHint = styled.p`
  margin: 0 0 12px;
  color: #8b8b8b;
  font-size: 13px;
  line-height: 1.45;
`;

const VoteRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
`;

const VoteChip = styled.button<{ $color: string; $active?: boolean }>`
  min-width: 42px;
  border: 1px solid ${({ $active, $color }) => ($active ? $color : "#3a3a3a")};
  background: ${({ $active }) => ($active ? "#1a1a1a" : "#111")};
  color: ${({ $color }) => $color};
  border-radius: 999px;
  padding: 7px 10px;
  font-weight: 800;
  cursor: pointer;
`;

const VoteCommentInput = styled.textarea`
  width: 100%;
  min-height: 88px;
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #111;
  color: #eee;
  font: inherit;
  resize: vertical;
`;

const SaveVoteButton = styled.button`
  margin-top: 10px;
  border: 0;
  border-radius: 999px;
  padding: 8px 16px;
  background: #1d9bf0;
  color: #081018;
  font-weight: 800;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: wait;
  }
`;

const ContributionList = styled.ul`
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
  text-align: left;
`;

const ContributionItem = styled.li`
  padding: 10px 12px;
  border: 1px solid #2a2a2a;
  border-radius: 10px;
  background: #111;
`;

const ContributionMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  color: #9aa4af;
  font-size: 13px;

  a {
    color: #1d9bf0;
    font-weight: 700;
    text-decoration: none;
  }
`;

const ContributionBody = styled.p`
  margin: 0;
  color: #ddd;
  font-size: 14px;
  line-height: 1.45;
  white-space: pre-wrap;
`;

const OwnerActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin: 0 0 16px;
`;

const EditProblemLink = styled(Link)`
  display: inline-block;
  padding: 8px 14px;
  border-radius: 999px;
  background: #2a2a2a;
  color: #fff;
  font-weight: 700;
  text-decoration: none;

  &:hover {
    background: #3a3a3a;
  }
`;

const DeleteProblemButton = styled.button`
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

const ReportButton = styled.button`
  display: inline;
  padding: 0;
  border: 0;
  background: none;
  color: #1d9bf0;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  text-decoration: underline;
`;

const ReportModal = styled.div`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: #1b1b1b;
  border: 1px solid #333;
  border-radius: 12px;
  padding: 20px;
  width: min(480px, calc(100% - 32px));
  z-index: 1000;
  color: white;
`;

const ReportTextArea = styled.textarea`
  width: 100%;
  min-height: 120px;
  margin: 12px 0;
  padding: 10px;
  border: 1px solid #444;
  border-radius: 8px;
  background: #111;
  color: white;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;
const AnswerInputContainer = styled.div`
  display: flex;
  align-items: baseline; /* Changed from center to baseline */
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
  line-height: 20px; /* Explicit line height */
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
  line-height: 20px; /* Match input line height */
  position: relative;
  top: -1px; /* Fine-tune alignment */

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
    border-color: #4CAF50;
  }
`;

const DigitSubmitButton = styled.button`
  width: 80px;
  height: 80px;
  background-color: #4CAF50;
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
  background-color: #9C27B0;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  margin: 20px 0;
`;

const HintButton = styled.button`
  position: fixed;
  left: 20px;
  bottom: 20px;
  padding: 10px 15px;
  background-color: #FF9800;
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: bold;
  cursor: pointer;
  z-index: 100;

  &:hover {
    background-color: #F57C00;
  }
`;

const HintModal = styled.div`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: #333;
  padding: 20px;
  border-radius: 8px;
  z-index: 1000;
  width: 80%;
  max-width: 600px;
  color: white;
`;

const HintOption = styled.button`
  display: block;
  width: 100%;
  padding: 10px;
  margin: 8px 0;
  background-color: #444;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  text-align: left;
  
  &:hover {
    background-color: #555;
  }
  
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const HintContent = styled.div`
  margin-top: 20px;
  padding: 15px;
  background-color: #444;
  border-radius: 4px;
`;

const Overlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.7);
  z-index: 999;
`;

const CloseButton = styled.button`
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
`;

const Problems: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { number } = useParams<{ number: string }>();
  const [problem, setProblem] = useState<ProblemData | null>(null);
  usePageTitle(problem ? `${problem.number}. ${problem.name}` : null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [digits, setDigits] = useState<number[]>([]);
  const [alreadySolved, setAlreadySolved] = useState(false);
  const [user] = useAuthState(auth);
  const [showHintModal, setShowHintModal] = useState(false);
  const [currentHintIndex, setCurrentHintIndex] = useState<number | null>(null);
  const [unlockedHints, setUnlockedHints] = useState<number[]>([]);
  const [coinCount, setCoinCount] = useState<number | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [problemId, setProblemId] = useState<string | null>(null);
  const [legacyChallengeId, setLegacyChallengeId] = useState<string | null>(null);
  const [contributions, setContributions] = useState<DifficultyContribution[]>([]);
  const [myDifficultyVote, setMyDifficultyVote] = useState<DifficultyVote | null>(null);
  const [pendingVote, setPendingVote] = useState<DifficultyVote | null>(null);
  const [voteComment, setVoteComment] = useState("");
  const [voteError, setVoteError] = useState("");
  const [voteBusy, setVoteBusy] = useState(false);
  const [canEditProblem, setCanEditProblem] = useState(false);
  const submittingAnswer = useRef(false);
  const rewardedThisVisit = useRef(false);
  const voteCommentHydrated = useRef(false);
  useEffect(() => {
    if (isTextAnswer(problem?.answerType)) return;
  
    const handleWheel = (e: WheelEvent) => {
      if (document.querySelector('.digit-input-container')?.contains(e.target as Node)) {
        e.preventDefault();
      }
    };
  
    document.addEventListener('wheel', handleWheel, { passive: false });
    return () => document.removeEventListener('wheel', handleWheel);
  }, [problem?.answerType]);
      useEffect(() => {
        const fetchCoinCount = async () => {
          if (!user) return;
      
          try {
            const usersQuery = query(collection(db, "users"), where("id", "==", auth.currentUser?.uid));
            const userSnapshot = await getDocs(usersQuery);
      
            if (!userSnapshot.empty) {
              const userDoc = userSnapshot.docs[0]; // Get the first matching document
              
             
      
              if (userDoc.exists()) {
                const userData = userDoc.data();
                setCoinCount(userData.coins ?? 0); // Use nullish coalescing to default to 0 if coins is undefined or null
              } else {
                setCoinCount(0); // Default to 0 if the user document doesn't exist
              }
            }
          } catch (error) {
            console.error("Error fetching coin count:", error);
            setCoinCount(0); // Default to 0 in case of an error
          }
        };
      
        fetchCoinCount();
      }, [user]);
   
  useEffect(() => {
    const fetchData = async () => {
      if (!number) return;

      try {
        setLoading(true);
        setError(null);
        setLegacyChallengeId(null);
        setProblem(null);
        setProblemId(null);

        rewardedThisVisit.current = false;
        if (number.startsWith("challenge-id-")) {
          const legacyId = number.slice("challenge-id-".length);
          const legacyChallenge = await getDoc(doc(db, "challenges", legacyId));
          if (!legacyChallenge.exists()) {
            throw new Error("Challenge not found");
          }
          setLegacyChallengeId(legacyId);
          setProblem(null);
          return;
        }

        if (number.startsWith("challenge-")) {
          const legacyNumber = Number(number.slice("challenge-".length));
          if (!Number.isInteger(legacyNumber)) {
            throw new Error("Invalid legacy Challenge number.");
          }
          const legacyChallenges = await getDocs(
            query(
              collection(db, "challenges"),
              where("number", "==", legacyNumber),
              limit(1)
            )
          );
          if (legacyChallenges.empty) {
            throw new Error(`Challenge ${legacyNumber} not found`);
          }
          setLegacyChallengeId(legacyChallenges.docs[0].id);
          setProblem(null);
          return;
        }

        const problemsRef = collection(db, "problems");
        const q = query(problemsRef, where("number", "==", parseInt(number)));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) throw new Error(`Problem ${number} not found`);
        
        const problemDoc = querySnapshot.docs[0];
        const problemData = problemDoc.data() as ProblemData;
        setProblemId(problemDoc.id);
        setProblem({
          ...problemData,
          tags: normalizeProblemTags(problemData.tags),
          attachments: parseAttachments(problemData.attachments),
        });

        if (user) {
          const profile = await getUserDocument(user.uid);
          const userData = profile?.data() as (UserData & { nickname?: string; isAdmin?: boolean }) | undefined;
          if (userData) {
            const problemNumber = parseInt(number || "", 10);
            const siblingUsers = await getDocs(
              query(collection(db, "users"), where("id", "==", user.uid))
            );
            const solvedAnywhere = [profile, ...siblingUsers.docs].some((entry) => {
              const list = entry?.data()?.solvedProblems;
              return Array.isArray(list) && list.includes(problemNumber);
            });
            setCoinCount(userData.coins ?? 0);
            setAlreadySolved(solvedAnywhere);
            setUnlockedHints(userData.unlockedHints?.[problemNumber] || []);
            setCanEditProblem(
              userData.nickname === "goto" ||
                userData.isAdmin === true ||
                problemData.creatorUID === user.uid
            );
          }
        } else {
          setCanEditProblem(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [number, user]);

  useEffect(() => {
    voteCommentHydrated.current = false;
    setVoteComment("");
    setPendingVote(null);
    setContributions([]);
  }, [problemId]);

  useEffect(() => {
    if (!problemId) return;
    const unsubscribe = onSnapshot(
      collection(db, "problems", problemId, "difficultyVotes"),
      (snapshot) => {
        const next: Record<string, DifficultyVote> = {};
        const nextContributions: DifficultyContribution[] = [];
        snapshot.docs.forEach((entry) => {
          const data = entry.data();
          if (!isDifficultyVote(data.vote)) return;
          next[entry.id] = data.vote;
          nextContributions.push({
            uid: typeof data.uid === "string" ? data.uid : entry.id,
            nickname: typeof data.nickname === "string" && data.nickname.trim() ? data.nickname : "solver",
            vote: data.vote,
            comment: typeof data.comment === "string" ? data.comment : "",
            votedAt: typeof data.votedAt === "string" ? data.votedAt : "",
          });
        });
        nextContributions.sort((a, b) => (b.votedAt || "").localeCompare(a.votedAt || ""));
        setContributions(nextContributions);
        const mine = user?.uid ? nextContributions.find((entry) => entry.uid === user.uid) : undefined;
        setMyDifficultyVote(mine?.vote ?? null);
        if (mine && !voteCommentHydrated.current) {
          setPendingVote(mine.vote);
          setVoteComment(mine.comment);
          voteCommentHydrated.current = true;
        }
        const community = communityDifficultyFromVotes(Object.values(next));
        if (community) {
          setProblem((current) =>
            current
              ? {
                  ...current,
                  communityDifficulty: community,
                  difficultyVoteCount: Object.keys(next).length,
                }
              : current
          );
        }
      }
    );
    return () => unsubscribe();
  }, [problemId, user?.uid]);

  useEffect(() => {
    if (!problem?.answerType) {
      setDigits([]);
      return;
    }

    const digitCount = parseInt(problem.answerType.replace('dig', '')) || 0;
    setDigits(Array(digitCount).fill(0));
  }, [problem?.answerType]);

  const handleDigitChange = useCallback((index: number, increment: number) => {
    setDigits(prev => {
      const newDigits = [...prev];
      newDigits[index] = (newDigits[index] + increment + 10) % 10;
      return newDigits;
    });
  }, []);

  const usesHearts = (answerType: string | undefined) => !isTextAnswer(answerType);

  const shouldDeductHeart = (answerType: string | undefined, previouslySolved: boolean) => {
    if (previouslySolved || !usesHearts(answerType)) return false;
    if (answerType === "dig7") return Math.random() < 0.20;
    return true;
  };

  const checkHeartRecovery = async (userId: string) => {
    try {
      const userRef = doc(db, "users", userId);
      const userDoc = await getDoc(userRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const now = new Date();
        const returnHeart = userData.returnHeart || [];
        
        const expiredReturns = returnHeart.filter((timestamp: unknown) => {
          if (timestamp instanceof Timestamp) {
            return timestamp.toDate() <= now;
          }
          if (timestamp instanceof Date) {
            return timestamp <= now;
          }
          if (typeof timestamp === 'object' && timestamp !== null && 'toDate' in timestamp) {
            return (timestamp as { toDate: () => Date }).toDate() <= now;
          }
          return false;
        });

        if (expiredReturns.length > 0) {
          const currentHearts = typeof userData.hearts === 'number' ? userData.hearts : 0;
          const heartsToRecover = Math.min(expiredReturns.length, 5 - currentHearts);
          const remainingReturns = returnHeart.filter((timestamp: unknown) => {
            if (timestamp instanceof Timestamp) {
              return timestamp.toDate() > now;
            }
            if (timestamp instanceof Date) {
              return timestamp > now;
            }
            if (typeof timestamp === 'object' && timestamp !== null && 'toDate' in timestamp) {
              return (timestamp as { toDate: () => Date }).toDate() > now;
            }
            return true;
          });

          const updatePayload: any = { returnHeart: remainingReturns };
          if (heartsToRecover > 0) {
            updatePayload.hearts = Math.min(5, currentHearts + heartsToRecover);
          }

          await updateDoc(userRef, updatePayload);
        }
      }
    } catch (error) {
      console.error("Error checking heart recovery:", error);
    }
  };
  useEffect(() => {
    if (!user) return;
  
    // Check heart recovery immediately
    checkHeartRecovery(user.uid);
    
    // Then check every minute
    const interval = setInterval(() => {
      checkHeartRecovery(user.uid);
    }, 60000); // 1 minute
    
    return () => clearInterval(interval);
  }, [user]);

  const getCurrentAnswer = () => {
    if (!problem) return '';

    return isTextAnswer(problem.answerType) ? answer : digits.join('');
  };
  const checkAnswer = async () => {
    const currentAnswer = getCurrentAnswer();
    if (!user || !problem || submittingAnswer.current) return;

    const cleanAnswer = currentAnswer.trim();
    if (cleanAnswer === "") {
      alert("Please enter an answer");
      return;
    }
    if (exceedsAnswerLimit(cleanAnswer, problem.answerMaxLength)) {
      alert(t("answer.tooLong"));
      return;
    }

    const problemNumber = parseInt(number || "", 10);

    if (Number.isNaN(problemNumber)) {
      alert("Unable to read the problem number.");
      return;
    }

    if (!problemId) {
      alert("Unable to identify this problem record.");
      return;
    }

    submittingAnswer.current = true;
    try {
      const userSnapshot = await getUserDocument(user.uid);

      if (!userSnapshot?.exists()) {
        alert("Unable to load user information.");
        return;
      }

      const userData = userSnapshot.data() as UserData;
      const currentHearts = userData.hearts ?? 0;
      const userRef = userSnapshot.ref;
      const siblingUsers = await getDocs(
        query(collection(db, "users"), where("id", "==", user.uid))
      );
      const previouslySolved =
        alreadySolved ||
        rewardedThisVisit.current ||
        [userSnapshot, ...siblingUsers.docs].some((entry) => {
          const list = entry.data()?.solvedProblems;
          return Array.isArray(list) && list.includes(problemNumber);
        });

      if (usesHearts(problem.answerType) && !previouslySolved && currentHearts <= 0) {
        alert("You have no hearts left. You cannot submit.");
        return;
      }

      const normalizedCorrectAnswer = problem.answer.trim();
      const isCorrect = symbolicKind(problem.answerType)
        ? judgeSymbolicAnswer(
            problem.answerType,
            {
              expression: normalizedCorrectAnswer,
              variables: problem.latexVariables || [],
              constants: problem.latexConstants || DEFAULT_LATEX_CONSTANTS,
              tolerance: problem.latexTolerance ?? LATEX_TOLERANCE,
            },
            cleanAnswer
          ).correct
        : normalizedCorrectAnswer === cleanAnswer;

      const problemRef = doc(db, "problems", problemId);
      const countedAsNewSolver = await runTransaction(db, async (transaction) => {
        const problemSnapshot = await transaction.get(problemRef);
        if (!problemSnapshot.exists()) {
          throw new Error("Problem record was not found.");
        }

        const solverNames = problemSnapshot.data().solverNames;
        const isNewSolver =
          isCorrect && (!Array.isArray(solverNames) || !solverNames.includes(user.uid));
        transaction.update(problemRef, {
          submissions: increment(1),
          ...(isNewSolver
            ? {
                solverNames: arrayUnion(user.uid),
                solvers: increment(1),
              }
            : {}),
        });
        return isNewSolver;
      });

      setProblem((current) =>
        current
          ? {
              ...current,
              submissions: (current.submissions ?? 0) + 1,
              solvers: (current.solvers ?? 0) + (countedAsNewSolver ? 1 : 0),
            }
          : current
      );

      if (previouslySolved) {
        setAlreadySolved(true);
        if (isCorrect) {
          alert("You already solved this problem.");
        } else {
          alert("Incorrect answer, but no heart was deducted.");
        }
        return;
      }

      if (isCorrect) {
        const reward = await runTransaction(db, async (transaction) => {
          const freshSnapshot = await transaction.get(userRef);
          const freshUser = freshSnapshot.data() as UserData;
          const uidRef = userDocumentRef(user.uid);
          const uidSnapshot = userRef.id === user.uid ? freshSnapshot : await transaction.get(uidRef);
          const uidSolved =
            uidSnapshot.exists() &&
            (uidSnapshot.data() as UserData).solvedProblems?.includes(problemNumber) === true;
          if (freshUser.solvedProblems?.includes(problemNumber) || uidSolved) {
            return null;
          }

          const solved = buildSolveReward(freshUser);
          transaction.update(userRef, {
            solvedProblems: arrayUnion(problemNumber),
            ...solved.patch,
          });
          if (userRef.id !== user.uid && uidSnapshot.exists()) {
            transaction.update(uidRef, {
              solvedProblems: arrayUnion(problemNumber),
            });
          }
          return solved;
        });

        if (!reward) {
          setAlreadySolved(true);
          return;
        }

        rewardedThisVisit.current = true;
        setAlreadySolved(true);
        await ensureUserDocumentAtUid(user.uid);
        if (userRef.id !== user.uid) {
          await updateDoc(doc(db, "users", user.uid), {
            solvedProblems: arrayUnion(problemNumber),
          });
        }
        setCoinCount((prev) => (prev ?? userData.coins ?? 0) + reward.awarded);

        const recovered = reward.hearts - currentHearts;
        const bonus = reward.factor
          ? ` Glucose raised the payout to ${reward.rate.toFixed(2)}×.`
          : "";
        const freezeNote = reward.usedFreezes > 0
          ? ` ${reward.usedFreezes} streak freeze${reward.usedFreezes === 1 ? "" : "s"} protected the missed day${reward.usedFreezes === 1 ? "" : "s"}.`
          : "";
        alert(
          `Correct! You earned ${reward.awarded} coin${reward.awarded === 1 ? "" : "s"} and recovered ${recovered} heart${recovered === 1 ? "" : "s"}.${bonus}${freezeNote}`
        );
        await syncUserProgress(user.uid, { force: true });
      } else {
        if (!shouldDeductHeart(problem.answerType, previouslySolved)) {
          alert(
            usesHearts(problem.answerType)
              ? "Incorrect answer, but your heart was spared."
              : "Incorrect answer. No heart was deducted."
          );
          return;
        }

        const recoveryTime = new Date();
        recoveryTime.setMinutes(recoveryTime.getMinutes() + HEART_RECOVERY_MINUTES);

        await updateDoc(userRef, {
          hearts: increment(-1),
          returnHeart: arrayUnion(recoveryTime),
        });

        alert("Incorrect answer. You lost 1 heart.");
      }
    } catch (err) {
      console.error("checkAnswer error:", err);
      alert(`An error occurred: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      submittingAnswer.current = false;
    }
  };
  const submitDifficultyVote = async () => {
    const vote = pendingVote;
    if (!user || !problemId || !alreadySolved || !vote) {
      setVoteError("Pick a difficulty before saving your contribution.");
      return;
    }
    const comment = voteComment.trim();
    if (comment.length > MAX_VOTE_COMMENT) {
      setVoteError(`Comments can be at most ${MAX_VOTE_COMMENT} characters.`);
      return;
    }
    setVoteBusy(true);
    setVoteError("");
    try {
      await ensureUserDocumentAtUid(user.uid);
      const profile = await getUserDocument(user.uid);
      const nickname = String(profile?.data()?.nickname || "").trim();
      if (!nickname) {
        setVoteError("Set a nickname on your profile before contributing.");
        return;
      }
      await setDoc(doc(db, "problems", problemId, "difficultyVotes", user.uid), {
        uid: user.uid,
        nickname,
        vote,
        comment,
        votedAt: new Date().toISOString(),
      });
      await syncUserProgress(user.uid, { force: true });
      voteCommentHydrated.current = true;
      const snapshot = await getDocs(collection(db, "problems", problemId, "difficultyVotes"));
      const votes = snapshot.docs
        .map((entry) => entry.data().vote)
        .filter(isDifficultyVote);
      const community = communityDifficultyFromVotes(votes);
      if (community) {
        await updateDoc(doc(db, "problems", problemId), {
          communityDifficulty: community,
          difficultyVoteCount: votes.length,
        });
      }
    } catch (voteFailure) {
      console.error(voteFailure);
      setVoteError(voteFailure instanceof Error ? voteFailure.message : "Could not save that vote.");
    } finally {
      setVoteBusy(false);
    }
  };

  const isUnofficial =
    typeof problem?.creator === "string" &&
    problem.creator.trim() !== "" &&
    problem.creator.trim() !== "goto";

  const submitReport = async () => {
    if (!user) {
      setReportMessage("Sign in to report a problem.");
      return;
    }
    const reason = reportReason.trim();
    if (!reason) {
      setReportMessage("Describe what is wrong with the problem.");
      return;
    }

    setReportBusy(true);
    setReportMessage("");
    try {
      await addDoc(collection(db, "problemReports"), {
        problemNumber: parseInt(number || "", 10),
        problemName: problem?.name || "",
        creator: problem?.creator || "",
        reporterUID: user.uid,
        reason,
        timestamp: new Date().toISOString(),
      });
      setReportReason("");
      setReportMessage(t("problems.reportSent"));
    } catch (reportError) {
      console.error("Error reporting problem:", reportError);
      setReportMessage("Could not send the report. Try again.");
    } finally {
      setReportBusy(false);
    }
  };

  const unlockHint = async (hintIndex: number) => {
    if (!user || !problem || !problem.hints) return;

    if (unlockedHints.includes(hintIndex)) {
      setCurrentHintIndex(hintIndex);
      return;
    }

    for (let i = 0; i < hintIndex; i++) {
      if (!unlockedHints.includes(i)) {
        alert(`You need to unlock Hint ${i + 1} first!`);
        return;
      }
    }

    if (!alreadySolved && (coinCount || 0) < 15) {
      alert("You need at least 15 coins to unlock a hint!");
      return;
    }

    try {
      const userUpdate: Record<string, unknown> = {
        [`unlockedHints.${problem.number}`]: arrayUnion(hintIndex),
      };

      if (!alreadySolved) {
        userUpdate.coins = increment(-15);
      }

      await updateDoc(doc(db, "users", user.uid), userUpdate);
      setUnlockedHints([...unlockedHints, hintIndex]);
      if (!alreadySolved) {
        setCoinCount(prev => (prev || 0) - 15);
      }
      setCurrentHintIndex(hintIndex);
    } catch (err) {
      console.error("Error unlocking hint:", err);
    }
  };

  const renderAnswerInput = () => {
    if (!problem) return null;

    const answerType = problem.answerType || 'str';

    if (isTextAnswer(answerType)) {
      return (
        <div>
          {symbolicKind(answerType) && (
            <p style={{ color: "#9aa4af", fontSize: 13, margin: "0 0 8px" }}>
              {answerType === "eqn" ? t("answer.eqnHelp") : t("answer.exprHelp")}{" "}
              {t("answer.variables")}: {(problem.latexVariables || []).join(", ") || "—"}.
            </p>
          )}
        <AnswerInputContainer>
          <AnswerInput
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={problem.answerMaxLength && problem.answerMaxLength > 0 ? problem.answerMaxLength : undefined}
            placeholder={answerType === "eqn" ? "x^2+3x=0" : answerType === "expr" || answerType === "latex" ? "x+2" : t("problems.answer")}
            onKeyPress={(e) => e.key === 'Enter' && checkAnswer()}
          />
          <SubmitButton onClick={checkAnswer}>
            <span>🚀</span> {t("problems.submit")}
          </SubmitButton>
        </AnswerInputContainer>
        </div>
      );
    }
    
    return (
      <div
  onWheel={(e) => e.preventDefault()}
  style={{
    overflow: 'hidden',
    touchAction: 'none',
    overscrollBehavior: 'none',
  }}
>
<AnswerInputContainer 
        className="digit-input-container"
        style={{ 
          overflow: 'hidden',
          touchAction: 'none',
          overscrollBehavior: 'none'
        }}
      >
    <DigitInputContainer>
    {digits.map((digit, index) => (
  <DigitInputBox
  key={index}
  onClick={() => handleDigitChange(index, 1)}
  onWheel={(e) => {
    e.preventDefault(); // 페이지 스크롤 항상 방지
    if (e.ctrlKey) {
      handleDigitChange(index, e.deltaY > 0 ? -1 : 1);
    }
  }}
  style={{
    touchAction: 'none',
    overscrollBehavior: 'contain',
  }}
>
  {digit}
</DigitInputBox>

   
   

))}

  
  <DigitSubmitButton onClick={checkAnswer}>
    🚀
  </DigitSubmitButton>
</DigitInputContainer>

      </AnswerInputContainer></div>
    );
  };

  if (loading) return <CenteredWrapper>{t("common.loading")}</CenteredWrapper>;

  if (legacyChallengeId) {
    return (
      <Challenge
        resourceCollection="challenges"
        resourceId={legacyChallengeId}
      />
    );
  }

  if (error) return <CenteredWrapper>Error: {error}</CenteredWrapper>;
  if (!problem) return <CenteredWrapper>{t("problems.notFound")}</CenteredWrapper>;

  return (
    <CenteredWrapper>
      <SideMenu coinCount={coinCount} />
      <ProblemHeader>
        {problem.number}. {problem.name}
        {subtaskListOf(problem.subtasks).length > 0 ? <SubtaskBadge>{t("problems.subtask")}</SubtaskBadge> : null}
      </ProblemHeader>
      <DifficultyLine>
        {t("problems.difficulty")}{" "}
        <DifficultyMark $color={DIFFICULTY_COLORS[displayDifficulty(problem)] || "#fff"}>
          {displayDifficulty(problem)}
        </DifficultyMark>
        {problem.difficultyVoteCount ? ` · ${problem.difficultyVoteCount} solver vote${problem.difficultyVoteCount === 1 ? "" : "s"}` : ""}
      </DifficultyLine>
      <ProblemStatsLine>
        <span>{problem.solvers ?? 0} {t("problems.solved")}</span>
        <span>{problem.submissions ?? 0} {t("problems.submissions")}</span>
      </ProblemStatsLine>
      {problem.tags && problem.tags.length > 0 && (
        <ProblemTags aria-label={t("problems.tags")}>
          {problem.tags.map((tag, index) => (
            <ProblemTag key={`${tag}-${index}`}>{tag}</ProblemTag>
          ))}
        </ProblemTags>
      )}
      <OwnerActions>
        {number ? <ProblemBoardLink to={`/problems/${number}/board`} /> : null}
      {canEditProblem && number && (
        <>
          <EditProblemLink to={`/problems/${number}/edit`}>{t("problems.edit")}</EditProblemLink>
          {problem.creatorUID === user?.uid && (
            <DeleteProblemButton
              type="button"
              onClick={() => {
                if (!problemId || !window.confirm(t("problems.deleteConfirm"))) return;
                void deleteDoc(doc(db, "problems", problemId))
                  .then(() => navigate("/playground"))
                  .catch((deleteError) => {
                    console.error(deleteError);
                    alert(deleteError instanceof Error ? deleteError.message : "Could not delete the problem.");
                  });
              }}
            >
              {t("problems.delete")}
            </DeleteProblemButton>
          )}
        </>
      )}
      </OwnerActions>
      {isUnofficial && (
        <CreatorLine>
          {t("problems.createdBy")}{" "}
          {problem.creatorUID && !isNamelessScholarName(problem.creator) ? (
            <Link to={`/profile/${problem.creatorUID}`}>
              <RatedNickname uid={problem.creatorUID} name={problem.creator || ""} />
            </Link>
          ) : (
            <RatedNickname name={problem.creator || ""} />
          )}
        </CreatorLine>
      )}
      
      <ProblemContent>
      <ReactMarkdown
        children={problem.statement}
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]} // Process LaTeX
      />
      <AttachmentList attachments={problem.attachments} />
    </ProblemContent>

      {renderAnswerInput()}

      {problem.isChallenge && problemId && (
        <Challenge
          resourceCollection="problems"
          resourceId={problemId}
          embedded
          canViewExampleAnswer={alreadySolved}
        />
      )}

{alreadySolved && (
  <ShowAnswerButton onClick={() => alert(`Answer: ${problem.answer}`)}>
    {t("problems.showAnswer")}
  </ShowAnswerButton>
)}

{alreadySolved && (
  <ContributeBox>
    <ContributeTitle>{t("problems.contribution")}</ContributeTitle>
    <ContributeHint>
      Solvers can vote on difficulty and leave a comment about the problem. The
      shown rating is the 15% adjusted mean of those votes, among N, Z, Q, R, C,
      H, O, and S.
    </ContributeHint>
    <VoteRow>
      {DIFFICULTY_VOTES.map((level) => (
        <VoteChip
          key={level}
          type="button"
          $color={DIFFICULTY_COLORS[level]}
          $active={(pendingVote ?? myDifficultyVote) === level}
          disabled={voteBusy}
          onClick={() => setPendingVote(level)}
        >
          {level}
        </VoteChip>
      ))}
    </VoteRow>
    <VoteCommentInput
      value={voteComment}
      maxLength={MAX_VOTE_COMMENT}
      placeholder={t("problems.optionalComment")}
      onChange={(event) => setVoteComment(event.target.value)}
    />
    <SaveVoteButton type="button" disabled={voteBusy || !pendingVote} onClick={submitDifficultyVote}>
      {voteBusy ? t("problems.saving") : t("problems.saveContribution")}
    </SaveVoteButton>
    {voteError && <ContributeHint style={{ color: "#ff8a8a", marginTop: 10 }}>{voteError}</ContributeHint>}
    {contributions.length > 0 && (
      <ContributionList>
        {contributions.map((entry) => (
          <ContributionItem key={entry.uid}>
            <ContributionMeta>
              {isNamelessScholarName(entry.nickname) ? (
                <RatedNickname name={entry.nickname} />
              ) : (
                <Link to={`/profile/${entry.uid}`}>
                  <RatedNickname uid={entry.uid} name={entry.nickname} />
                </Link>
              )}
              <DifficultyMark $color={DIFFICULTY_COLORS[entry.vote] || "#fff"}>
                {entry.vote}
              </DifficultyMark>
              {entry.votedAt ? new Date(entry.votedAt).toLocaleDateString() : null}
            </ContributionMeta>
            {entry.comment ? <ContributionBody>{entry.comment}</ContributionBody> : null}
          </ContributionItem>
        ))}
      </ContributionList>
    )}
  </ContributeBox>
)}

      {problem.hints && problem.hints.length > 0 && (
        <HintButton onClick={() => setShowHintModal(true)}>
          💡 {t("problems.hints")}
        </HintButton>
      )}

      {showHintModal && problem.hints && (
        <>
          <Overlay onClick={() => setShowHintModal(false)} />
          <HintModal>
            <CloseButton onClick={() => setShowHintModal(false)}>×</CloseButton>

            <h2>
              {alreadySolved ? t("problems.freeHints") : t("problems.paidHints")}
            </h2>

            {problem.hints.map((_, index) => (
              <HintOption
                key={index}
                onClick={() => unlockHint(index)}
                disabled={index > 0 && !unlockedHints.includes(index - 1)}
              >
                {`Hint ${index + 1}`}
                {unlockedHints.includes(index) ? " ✔️" : ""}
                {!alreadySolved && !unlockedHints.includes(index)
                  ? " 🔒 15 coins"
                  : ""}
              </HintOption>
            ))}

            {currentHintIndex !== null &&
              unlockedHints.includes(currentHintIndex) && (
                <HintContent>
                  <ReactMarkdown
                    remarkPlugins={[remarkMath, remarkGfm]}
                    rehypePlugins={[rehypeKatex]}
                  >
                    {problem.hints[currentHintIndex]}
                  </ReactMarkdown>
                </HintContent>
              )}
          </HintModal>
        </>
      )}

      {problem.source && (
        <Source>
          {t("problems.source")}:{" "}
          {problem.sourcelink ? (
            <a
              href={problem.sourcelink}
              target="_blank"
              rel="noreferrer"
            >
              {problem.source}
            </a>
          ) : (
            problem.source
          )}
        </Source>
      )}

      {isUnofficial && (
        <UnofficialNotice>
          This problem is not made/registered by GADTAC Official. If something is
          wrong with the problem, press{" "}
          <ReportButton type="button" onClick={() => {
            setReportMessage("");
            setShowReportModal(true);
          }}>
            [{t("problems.report")}]
          </ReportButton>
        </UnofficialNotice>
      )}

      {showReportModal && (
        <>
          <Overlay onClick={() => setShowReportModal(false)} />
          <ReportModal>
            <CloseButton onClick={() => setShowReportModal(false)}>×</CloseButton>
            <h2>{t("problems.reportTitle", { number: problem.number })}</h2>
            <p style={{ color: "#aaa", marginTop: 8 }}>
              {t("problems.reportHelp")}
            </p>
            <ReportTextArea
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
              placeholder={t("problems.reportPlaceholder")}
              maxLength={2000}
            />
            {reportMessage && <p style={{ color: reportMessage === t("problems.reportSent") ? "#7dcea0" : "#ff8a8a" }}>{reportMessage}</p>}
            <HintOption
              onClick={submitReport}
              disabled={reportBusy}
              style={{ textAlign: "center" }}
            >
              {reportBusy ? t("problems.sending") : t("problems.sendReport")}
            </HintOption>
          </ReportModal>
        </>
      )}
    </CenteredWrapper>
  );
};

export default Problems;
