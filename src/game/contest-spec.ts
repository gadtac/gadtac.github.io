import { Timestamp } from "firebase/firestore";
import {
  DEFAULT_LATEX_CONSTANTS,
  formatConstantMap,
} from "./latex-answer";

export const CONTEST_ANSWER_TYPES = ["str", "dig3", "dig5", "dig7", "expr", "eqn"] as const;
export type ContestAnswerType = (typeof CONTEST_ANSWER_TYPES)[number] | "latex";
export const CONTEST_DIFFICULTIES = ["0", "N", "Z", "Q", "R", "C", "H", "O", "S"] as const;

export type ContestTimingMode = "fixed" | "personal";
export type ContestJudgeMode = "instant" | "delayed";

export type ContestProblemDraft = {
  key: string;
  title: string;
  context: string;
  answer: string;
  answerType: ContestAnswerType;
  latexVariables: string;
  latexConstants: string;
  difficulty: string;
  tags: string[];
  hints: string[];
  judgeMode: ContestJudgeMode;
  score: number;
  penalty: number;
  correctScore: number;
  wrongScore: number;
};

export function emptyContestProblem(): ContestProblemDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: "",
    context: "",
    answer: "",
    answerType: "str",
    latexVariables: "x, y",
    latexConstants: formatConstantMap(DEFAULT_LATEX_CONSTANTS),
    difficulty: "0",
    tags: [],
    hints: [""],
    judgeMode: "instant",
    score: 100,
    penalty: 0,
    correctScore: 100,
    wrongScore: 0,
  };
}

export function timestampLikeMs(raw: unknown) {
  if (raw && typeof raw === "object" && "toMillis" in raw && typeof (raw as Timestamp).toMillis === "function") {
    return (raw as Timestamp).toMillis();
  }
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  return 0;
}

export function accountCreatedAtMs(data: Record<string, unknown> | undefined) {
  return timestampLikeMs(data?.timestamp);
}

export function accountAgeDays(data: Record<string, unknown> | undefined) {
  const created = accountCreatedAtMs(data);
  if (!created) return 0;
  return (Date.now() - created) / 86_400_000;
}

export function gammaMembershipDays(data: Record<string, unknown> | undefined) {
  const joined = timestampLikeMs(data?.joinedAt);
  if (!joined) return 0;
  return (Date.now() - joined) / 86_400_000;
}

export function contestWindow(data: Record<string, unknown>) {
  const startedOn =
    data.startedOn instanceof Timestamp
      ? data.startedOn.toMillis()
      : typeof data.startDate === "string"
        ? Date.parse(data.startDate)
        : 0;
  const endingAt =
    data.endingAt instanceof Timestamp
      ? data.endingAt.toMillis()
      : 0;
  return { startedOn, endingAt };
}

export function personalSessionMs(data: Record<string, unknown>, uid: string) {
  const sessions = data.sessions;
  if (!sessions || typeof sessions !== "object") return 0;
  const raw = (sessions as Record<string, unknown>)[uid];
  if (raw instanceof Timestamp) return raw.toMillis();
  if (raw && typeof raw === "object" && "toMillis" in raw && typeof (raw as Timestamp).toMillis === "function") {
    return (raw as Timestamp).toMillis();
  }
  if (typeof raw === "number") return raw;
  return 0;
}

export function contestTimeLeftMs(
  data: Record<string, unknown>,
  uid: string,
  now = Date.now()
) {
  const { startedOn, endingAt } = contestWindow(data);
  const windowLeft = endingAt ? endingAt - now : Number.POSITIVE_INFINITY;
  if (data.timingMode !== "personal") {
    return windowLeft;
  }
  const duration = typeof data.durationMinutes === "number" ? data.durationMinutes : 0;
  const started = personalSessionMs(data, uid);
  if (!started) return Math.min(windowLeft, duration * 60_000);
  return Math.min(windowLeft, started + duration * 60_000 - now);
}

export function contestIsOpen(data: Record<string, unknown>, now = Date.now()) {
  const { startedOn, endingAt } = contestWindow(data);
  if (data.timingMode === "personal") {
    return now >= startedOn && now < endingAt;
  }
  return now >= startedOn && now < endingAt;
}

export function problemIsInstant(
  contest: Record<string, unknown>,
  problem: Record<string, unknown>
) {
  if (typeof problem.instantJudge === "boolean") return problem.instantJudge;
  return contest.instantJudge !== false;
}

export function delayedResultForUser(problem: Record<string, unknown>, uid: string) {
  const results = problem.delayedResults;
  if (!results || typeof results !== "object") return null;
  const entry = (results as Record<string, unknown>)[uid];
  if (!entry || typeof entry !== "object") return null;
  const rec = entry as Record<string, unknown>;
  return {
    correct: rec.correct === true,
    delta: typeof rec.delta === "number" ? rec.delta : 0,
  };
}

export function delayedScoreMapFromProblems(problems: Array<Record<string, unknown>>) {
  const extras: Record<string, number> = {};
  for (const problem of problems) {
    const results = problem.delayedResults;
    if (!results || typeof results !== "object") continue;
    for (const [uid, entry] of Object.entries(results as Record<string, unknown>)) {
      if (!entry || typeof entry !== "object") continue;
      const delta = (entry as Record<string, unknown>).delta;
      extras[uid] = (extras[uid] || 0) + (typeof delta === "number" ? delta : 0);
    }
  }
  return extras;
}

export function scoreDeltaForAttempt(
  contest: Record<string, unknown>,
  problem: Record<string, unknown>,
  isCorrect: boolean
) {
  if (problemIsInstant(contest, problem)) {
    const score = typeof problem.score === "number" ? problem.score : 100;
    const penalty = typeof problem.penalty === "number" ? problem.penalty : 0;
    return isCorrect ? score : -penalty;
  }
  const correctScore =
    typeof problem.correctScore === "number" ? problem.correctScore : 100;
  const wrongScore = typeof problem.wrongScore === "number" ? problem.wrongScore : 0;
  return isCorrect ? correctScore : wrongScore;
}
