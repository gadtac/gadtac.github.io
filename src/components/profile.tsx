import { Link, useNavigate, useParams } from "react-router-dom";
import styled, { keyframes } from "styled-components";
import { useEffect, useMemo, useState } from "react";
import { auth, db } from "../firebase";
import { arrayUnion, collection, query, where, getDocs, updateDoc } from "firebase/firestore";
import { openOrCreateDirectMessage } from "../game/direct-message";
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "firebase/auth";
import SideMenu from "./sidemenu";
import {
  getAuthUserDocument,
  getUserDocument as resolveUserDocument,
} from "../user-document";
import { findUserDocByIdentifier } from "../game/find-user";
import { DIFFICULTY_COLORS, displayDifficulty } from "../game/difficulty";
import {
  BADGE_CATALOG,
  computeRating,
  DIFFICULTY_POINTS,
  difficultyPoints,
  difficultyRank,
  earnedBadgeIds,
  ratingColor as colorForRating,
  ratingStatus as statusForRating,
  storedRatingStatusField,
} from "../game/rating";
import { calculateUserProgress } from "../game/user-progress";
import { RatedNickname } from "./rated-nickname";
import { AffiliationFields } from "./affiliation-fields";
import { BuildingIcon, SchoolIcon } from "./profile-icons";
import { SchoolLabel } from "./school-label";
import AccountDeletionDialog from "./account-deletion-dialog";
import { useLanguage } from "../language";
import { usePageTitle } from "../page-title";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
  normalizeAffiliationList,
  showEmailPublicly,
} from "../game/profile-info";

interface UserData {
  email: string;
  id?: string;
  nickname?: string;
  rating?: number;
  ratingStatus?: string;
  solvedProblems?: number[];
  streak?: number;
  badges?: string[];
  commentCount?: number;
  createdProblemCount?: number;
  contributionCount?: number;
  showEmail?: boolean;
  schools?: string[];
  workplaces?: string[];
}

type SolvedProblemSummary = {
  number: number;
  name: string;
  difficulty: string;
};

type ProfileRatingBreakdown = {
  sigma1: number;
  sigma2: number;
  sigma3: number;
  solvedCount: number;
  createdProblemCount: number;
  contributionCount: number;
};

const RATING_FORMULA_LATEX = String.raw`$$
\begin{aligned}
q(d)&=\begin{cases}
4&d=\mathrm{N}\\
8&d=\mathrm{Z}\\
14&d=\mathrm{Q}\\
18&d=\mathrm{R}\\
23&d=\mathrm{C}\\
27&d=\mathrm{H}\\
30&d=\mathrm{O}\\
35&d=\mathrm{S}\\
0&\text{otherwise}
\end{cases}\\
J&=\{\text{solved-problem IDs}\},\quad n=|J|,\quad d_j=\text{difficulty of }j,\quad s_j=q(d_j)\\
s_{(1)}&\ge s_{(2)}\ge\cdots\ge s_{(n)}\\
\sigma_1&=\sum_{i=1}^{\min(100,n)}s_{(i)}\\
\sigma_2&=\left\lfloor220\left(1-0.999^n\right)\right\rfloor\\
\sigma_3&=\left\lfloor100\left(1-0.997^{\max(0,c+0.1v)}\right)\right\rfloor\\
R&=\sigma_1+\sigma_2+\sigma_3
\end{aligned}
$$`;

type SolvedSort = "difficulty-sn" | "difficulty-ns" | "name-az" | "name-za" | "number-asc" | "number-desc";

async function fetchSolvedProblemNames(
  numbers: number[],
  options: { strict?: boolean } = {}
) {
  if (numbers.length === 0) return [] as SolvedProblemSummary[];

  try {
    const problemsRef = collection(db, "problems");
    const summaries: SolvedProblemSummary[] = [];
    for (let i = 0; i < numbers.length; i += 10) {
      const batch = numbers.slice(i, i + 10).filter(
        (item) => typeof item === "number" && Number.isFinite(item)
      );
      if (batch.length === 0) continue;
      const problemSnapshot = await getDocs(query(problemsRef, where("number", "in", batch)));
      problemSnapshot.docs.forEach((entry) => {
        const data = entry.data();
        if (typeof data.number === "number") {
          summaries.push({
            number: data.number,
            name: typeof data.name === "string" ? data.name : `#${data.number}`,
            difficulty: displayDifficulty(data),
          });
        }
      });
    }
    numbers.forEach((number) => {
      if (!summaries.some((item) => item.number === number)) {
        summaries.push({ number, name: `#${number}`, difficulty: "0" });
      }
    });
    return summaries;
  } catch (err) {
    console.error("Error fetching solved problems:", err);
    if (options.strict) throw err;
    return [];
  }
}

const BLACKBOARD_DIFFICULTY: Record<string, string> = {
  N: "ℕ",
  Z: "ℤ",
  Q: "ℚ",
  R: "ℝ",
  C: "ℂ",
  H: "ℍ",
  O: "𝕆",
  S: "𝕊",
};

const formatDifficultyLabel = (difficulty: string) =>
  `[${BLACKBOARD_DIFFICULTY[difficulty] || difficulty}]`;

const problemGloom = (color: string) => keyframes`
  0%, 100% {
    box-shadow: 0 0 8px ${color}40, 0 0 0 1px ${color}55;
  }
  50% {
    box-shadow: 0 0 18px ${color}88, 0 0 0 1px ${color}aa;
  }
`;

const RatingFormulaBlock = styled.div`
  overflow-x: auto;
  padding: 14px 18px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(3, 10, 22, 0.48);
  color: #f1f5f9;

  .katex-display {
    margin: 0;
    text-align: left;
  }
`;

// Styled components
const UserUID = styled.div`
  font-size: 14px;
  color: #cbd5e1;
  font-weight: 400;
  margin-top: 10px;
  opacity: 0.88;
`;

const Wrapper = styled.div`
  min-height: 100vh;
  padding: 96px 24px 32px;
  position: relative;
  margin: 0;
  font-family: 'Inter', system-ui, sans-serif;
  color: #fff;

  @media (max-width: 960px) {
    padding: 80px 16px 24px;
  }
`;

const PageContent = styled.div`
  width: min(1180px, 100%);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 28px;

  @media (max-width: 960px) {
    gap: 22px;
  }
`;

const ProfileCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  padding: 30px;
  background: rgba(12, 18, 40, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 28px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.25);

  @media (max-width: 960px) {
    padding: 24px;
  }
`;

const ProfileActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const BottomPanel = styled.div`
  width: 100%;
  background: rgba(10, 18, 32, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 28px;
  padding: 28px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.24);
  display: flex;
  flex-direction: column;
  gap: 18px;

  @media (max-width: 960px) {
    padding: 20px;
  }
`;

const RatingPanel = styled(BottomPanel)`
  gap: 20px;
`;

const RatingSectionHeading = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
`;

const RatingDescription = styled.p`
  color: #cbd5e1;
  margin: 8px 0 0;
  line-height: 1.55;
`;

const RatingSummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
`;

const RatingMetric = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.035);

  span {
    color: #b6c4d6;
    font-size: 13px;
  }

  strong {
    color: #f8fafc;
    font-size: 24px;
  }

  small {
    color: #9fb0c4;
    line-height: 1.4;
  }
`;

const RatingSubheading = styled.h3`
  color: #e0f1ff;
  margin: 0;
  font-size: 17px;
`;

const RatingDifficultyLegend = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const RatingDifficultyChip = styled.span`
  padding: 7px 10px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: #dce7f3;
  font-size: 13px;
`;

const RatingTableScroll = styled.div`
  max-height: 380px;
  overflow: auto;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 14px;
`;

const RatingProblemTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  text-align: left;

  th,
  td {
    padding: 10px 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  }

  th {
    position: sticky;
    top: 0;
    background: #101b2c;
    color: #b6c4d6;
    font-size: 12px;
    z-index: 1;
  }

  td {
    color: #e2e8f0;
    font-size: 14px;
  }

  @media (max-width: 600px) {
    th,
    td {
      padding: 9px 7px;
      font-size: 12px;
    }
  }
`;

const RatingFeedback = styled.div<{ $error: boolean }>`
  color: ${({ $error }) => ($error ? "#fca5a5" : "#86efac")};
  font-size: 14px;
`;

const ActionButton = styled.button`
  background-color: #4f8bff;
  color: white;
  border: none;
  border-radius: 14px;
  padding: 10px 14px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 12px 28px rgba(79, 139, 255, 0.22);
  transition: transform 0.2s, background-color 0.2s, box-shadow 0.2s;

  &:hover {
    transform: translateY(-1px);
    background-color: #3f75e3;
    box-shadow: 0 16px 34px rgba(79, 139, 255, 0.28);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.6;
    transform: none;
  }
`;

const QuietButton = styled.button`
  background: transparent;
  color: #c5d6ea;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 14px;
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    color: white;
    border-color: rgba(255, 255, 255, 0.32);
  }
`;

const DangerButton = styled.button`
  margin-left: auto;
  background: transparent;
  color: #ff8a8a;
  border: 1px solid rgba(180, 35, 24, 0.55);
  border-radius: 14px;
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    color: #fff;
    background: rgba(180, 35, 24, 0.2);
    border-color: #b42318;
  }
`;

const SolvedSection = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-start;
  margin-top: 16px;
`;

const SolvedProblemCard = styled.div<{ $glow: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 16px 22px;
  border-radius: 24px;
  border: 1px solid ${({ $glow }) => `${$glow}88`};
  background: linear-gradient(135deg, rgba(10, 18, 32, 0.98), rgba(20, 32, 55, 0.96));
  color: ${({ $glow }) => $glow};
  cursor: pointer;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  min-width: 220px;
  max-width: 100%;
  font-size: 15px;
  line-height: 1.4;
  font-weight: 700;
  animation: ${({ $glow }) => problemGloom($glow)} 2.6s ease-in-out infinite;
  transition: transform 0.2s, background 0.2s, border-color 0.2s;

  &:hover {
    transform: translateY(-2px);
    background: linear-gradient(135deg, rgba(28, 46, 76, 0.98), rgba(34, 56, 88, 0.96));
    border-color: ${({ $glow }) => $glow};
  }
`;

const SolvedProblemName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const SolvedProblemDifficulty = styled.span`
  flex: 0 0 auto;
  margin-left: 10px;
  padding-left: 10px;
  border-left: 1px solid currentColor;
  font-family: "Cambria Math", "STIX Two Math", serif;
`;

const SortBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const SortChip = styled.button<{ $active: boolean }>`
  border: 1px solid ${({ $active }) => ($active ? "#7eb6ff" : "rgba(255,255,255,0.16)")};
  background: ${({ $active }) => ($active ? "rgba(79, 139, 255, 0.28)" : "rgba(255,255,255,0.04)")};
  color: #f8fafc;
  border-radius: 999px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const BadgeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
`;

const BadgeCard = styled.div<{ $earned: boolean }>`
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid ${({ $earned }) => ($earned ? "rgba(255, 215, 0, 0.45)" : "rgba(255,255,255,0.08)")};
  background: ${({ $earned }) =>
    $earned ? "rgba(255, 215, 0, 0.12)" : "rgba(255,255,255,0.03)"};
  opacity: ${({ $earned }) => ($earned ? 1 : 0.45)};
`;

const BadgeName = styled.div`
  font-weight: 800;
  margin-bottom: 4px;
`;

const BadgeHint = styled.div`
  color: #cbd5e1;
  font-size: 13px;
  line-height: 1.4;
`;

const BadgeHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const BadgeLink = styled(Link)`
  color: #9dc5e8;
  font-weight: 700;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const SolvedSectionTitle = styled.h2`
  color: #e0f1ff;
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.03em;
`;

const UserInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 28px;
  background-color: rgba(56, 72, 97, 0.92);
  border-radius: 22px;
  color: white;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);

  @media (max-width: 960px) {
    padding: 22px;
  }
`;

const IdentityRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px 24px;
`;

const Rating = styled.div<{ color: string }>`
  font-size: 28px;
  font-weight: 800;
  color: ${(props) => props.color || "white"};
`;

const RatingWithInfo = styled.div`
  display: inline-flex;
  align-items: flex-start;
  gap: 8px;
`;

const RatingInfoButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.55);
  border-radius: 50%;
  background: transparent;
  color: #e2e8f0;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 2px;

  &:hover {
    background: rgba(255, 255, 255, 0.12);
  }
`;

const Nickname = styled.div`
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: white;
  line-height: 1.1;
`;

const MetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  color: #d7e2ee;
  font-size: 15px;
`;

const AffiliationList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const AffiliationChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(8, 16, 32, 0.28);
  font-size: 14px;
`;

const HiddenNote = styled.span`
  color: #9fb0c4;
  font-size: 13px;
`;

const ToggleRow = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: #c5d6ea;
  font-size: 13px;
  font-weight: 700;
`;

const SettingsWindow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
`;

const EditPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 16px;
  background: rgba(10, 18, 32, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.08);
`;

const ChangeNicknameForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
`;

const ChangePasswordForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
`;




const Profile = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { uid } = useParams<{ uid?: string }>();
  const decodedUID = (() => {
    try {
      return decodeURIComponent(uid || "");
    } catch {
      return uid || "";
    }
  })();
  const [userData, setUserData] = useState<UserData | null>(null); // Define type for userData
  usePageTitle(userData?.nickname);
  const [rating, setRating] = useState(0); // Default rating
  const [ratingColor, setRatingColor] = useState("white"); // Default color
  const [ratingStatus, setRatingStatus] = useState("Unranked"); // Default status
  const [ratingBreakdown, setRatingBreakdown] = useState<ProfileRatingBreakdown | null>(null);
  const [isRatingFormulaOpen, setIsRatingFormulaOpen] = useState(false);
  const [isRecalculatingRating, setIsRecalculatingRating] = useState(false);
  const [ratingRecalculationMessage, setRatingRecalculationMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [ratingCalculationError, setRatingCalculationError] = useState(false);
  const [loading, setLoading] = useState(true); // Loading state
  const [error, setError] = useState(""); // Error state
  const [solvedProblems, setSolvedProblems] = useState<SolvedProblemSummary[]>([]);
  const [solvedSort, setSolvedSort] = useState<SolvedSort>("difficulty-sn");
  const [badgeIds, setBadgeIds] = useState<string[]>([]);
  const user = auth.currentUser;
  const [isEditingNickname, setIsEditingNickname] = useState(false); // Nickname editing state
  const [newNickname, setNewNickname] = useState(""); // New nickname
  const [isChangingPassword, setIsChangingPassword] = useState(false); // Password changing state
  const [currentPassword, setCurrentPassword] = useState(""); // Current password
  const [newPassword, setNewPassword] = useState(""); // New password
  const [coinCount, setCoinCount] = useState<number | null>(null);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [areFriends, setAreFriends] = useState(false);
  const [friendRequestPending, setFriendRequestPending] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);
  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;
  
      try {
        const userDoc = await resolveUserDocument(user.uid);

        if (userDoc?.exists()) {
          const userData = userDoc.data();
          setCoinCount(userData.coins ?? 0);
        } else {
          setCoinCount(0);
        }
      } catch (error) {
        console.error("Error fetching coin count:", error);
        setCoinCount(0); // Default to 0 in case of an error
      }
    };
  
    fetchCoinCount();
  }, [user]);

  useEffect(() => {
    let cancelled = false;

    const snapshotExists = (
      snapshot: Awaited<ReturnType<typeof resolveUserDocument>> | Awaited<ReturnType<typeof findUserDocByIdentifier>>
    ) => {
      if (!snapshot) return false;
      try {
        return typeof snapshot.exists === "function" ? snapshot.exists() : Boolean(snapshot.exists);
      } catch {
        return false;
      }
    };

    const loadProfileDoc = async (key: string) => {
      try {
        const direct = await resolveUserDocument(key);
        if (snapshotExists(direct)) return direct;
      } catch (error) {
        console.error("Error resolving user document:", error);
      }
      try {
        const found = await findUserDocByIdentifier(key);
        if (snapshotExists(found)) return found;
      } catch (error) {
        console.error("Error finding user document:", error);
      }
      return null;
    };

    const fetchUserData = async () => {
      try {
        await auth.authStateReady();
        const current = auth.currentUser;
        if (!current) {
          navigate("/login");
          return;
        }

        const emailToSearch = decodedUID || current.uid;
        if (!emailToSearch) {
          if (!cancelled) {
            setError("No email provided");
            setLoading(false);
          }
          return;
        }

        const viewingOwn =
          !decodedUID ||
          decodedUID === current.uid ||
          decodedUID.toLowerCase() === (current.email || "").toLowerCase();
        let userDoc = viewingOwn
          ? await getAuthUserDocument(current)
          : await loadProfileDoc(emailToSearch);
        if (!userDoc) {
          await new Promise((resolve) => window.setTimeout(resolve, 250));
          userDoc = viewingOwn
            ? await getAuthUserDocument(current)
            : await loadProfileDoc(emailToSearch);
        }

        if (!userDoc) {
          if (!cancelled) {
            setError(
              viewingOwn ? t("account.profileLoadError") : t("account.deletedProfile")
            );
            setLoading(false);
          }
          return;
        }

        const rawData = userDoc.data() || {};
        const loaded = rawData as UserData;
        const profileUid = loaded.id || userDoc.id;
        const isOwnProfile = current.uid === userDoc.id || current.uid === profileUid;
        const solved = Array.isArray(loaded.solvedProblems)
          ? Array.from(
              new Set(
                loaded.solvedProblems.filter(
                  (item): item is number =>
                    typeof item === "number" && Number.isFinite(item)
                )
              )
            )
          : [];
        let summaries: SolvedProblemSummary[] = [];
        let progress: Awaited<ReturnType<typeof calculateUserProgress>> | null = null;
        try {
          summaries = await fetchSolvedProblemNames(solved, { strict: true });
          progress = await calculateUserProgress(profileUid, loaded, {
            difficultiesByNumber: new Map(
              summaries.map((summary) => [summary.number, summary.difficulty])
            ),
          });
        } catch (calculationError) {
          console.error("Could not calculate profile rating:", calculationError);
        }
        const displayRating = progress?.rating ??
          (typeof loaded.rating === "number" && Number.isFinite(loaded.rating)
            ? Math.floor(loaded.rating)
            : 0);
        const displayStatus =
          progress
            ? statusForRating(progress.rating)
            : storedRatingStatusField(rawData as Record<string, unknown>) ||
              statusForRating(displayRating);
        const streak = typeof loaded.streak === "number" ? loaded.streak : 0;
        const commentCount =
          typeof loaded.commentCount === "number" ? loaded.commentCount : 0;
        const nextBadges =
          progress?.badges || earnedBadgeIds(solved.length, streak, commentCount);

        if (cancelled) return;
        setRatingBreakdown(null);
        setIsRatingFormulaOpen(false);
        setRatingRecalculationMessage(null);
        setRatingCalculationError(!progress);
        setRating(displayRating);
        setRatingColor(colorForRating(displayRating));
        setRatingStatus(displayStatus);
        setBadgeIds(nextBadges);
        setUserData({
          ...loaded,
          id: profileUid,
          ...(progress
            ? {
                rating: progress.rating,
                ratingStatus: statusForRating(progress.rating),
                createdProblemCount: progress.createdProblemCount,
                contributionCount: progress.contributionCount,
              }
            : {}),
        });
        setSolvedProblems(summaries);
        if (!isOwnProfile) {
          try {
            const me = await resolveUserDocument(current.uid);
            const mine = me?.data();
            const friends: string[] = Array.isArray(mine?.friends) ? mine.friends : [];
            const sent: string[] = Array.isArray(mine?.sentFriendRequests) ? mine.sentFriendRequests : [];
            setAreFriends(friends.includes(profileUid));
            setFriendRequestPending(sent.includes(profileUid));
          } catch (socialError) {
            console.error("Error loading friend state:", socialError);
            setAreFriends(false);
            setFriendRequestPending(false);
          }
        } else {
          setAreFriends(false);
          setFriendRequestPending(false);
        }
        setError("");
        setLoading(false);
      } catch (error) {
        console.error("Error fetching user data:", error);
        if (!cancelled) {
          setError(t("account.profileLoadError"));
          setLoading(false);
        }
      }
    };

    void fetchUserData();
    return () => {
      cancelled = true;
    };
  }, [decodedUID, navigate, t]);

  // Handle nickname change
  const handleNicknameChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (auth.currentUser && userData) {
      try {
        // Search for the document where uid field matches the current user's UID
        const userDoc = await resolveUserDocument(auth.currentUser.uid);

        if (userDoc) {
          await updateDoc(userDoc.ref, { nickname: newNickname });
          setUserData({ ...userData, nickname: newNickname });
          setIsEditingNickname(false);
        } else {
          console.error("No user document found for the current UID.");
        }
      } catch (error) {
        console.error("Error updating nickname:", error);
      }
    }
  };

  const saveProfilePatch = async (patch: Partial<UserData>) => {
    if (!auth.currentUser || !userData) return;
    const userDoc = await resolveUserDocument(auth.currentUser.uid);
    if (!userDoc) return;
    await updateDoc(userDoc.ref, patch);
    setUserData({ ...userData, ...patch });
  };
  
  

  // Handle password change
  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (auth.currentUser) {
      try {
        const credential = EmailAuthProvider.credential(auth.currentUser.email!, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
        alert("Password updated successfully!");
        window.location.reload(); // Reload the page to reflect changes
      } catch (error) {
        console.error("Error updating password:", error);
        alert("Failed to update password. Please check your current password.");
      }
    }
  };
  const sortedSolvedProblems = useMemo(() => {
    const next = [...solvedProblems];
    next.sort((left, right) => {
      if (solvedSort === "difficulty-sn") {
        return difficultyRank(right.difficulty) - difficultyRank(left.difficulty);
      }
      if (solvedSort === "difficulty-ns") {
        return difficultyRank(left.difficulty) - difficultyRank(right.difficulty);
      }
      if (solvedSort === "name-az") {
        return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
      }
      if (solvedSort === "name-za") {
        return right.name.localeCompare(left.name, undefined, { sensitivity: "base" });
      }
      if (solvedSort === "number-desc") {
        return right.number - left.number;
      }
      return left.number - right.number;
    });
    return next;
  }, [solvedProblems, solvedSort]);

  const viewingUid = decodedUID || user?.uid || "";
  const isOwnProfile = Boolean(
    user && (user.uid === viewingUid || user.uid === userData?.id)
  );

  const handleToggleRatingFormula = () => {
    const shouldOpen = !isRatingFormulaOpen;
    setIsRatingFormulaOpen(shouldOpen);
    if (!shouldOpen || ratingBreakdown || !userData) return;

    const breakdown = computeRating({
      difficulties: solvedProblems.map((problem) => problem.difficulty || "0"),
      solvedCount: solvedProblems.length,
      createdCount:
        typeof userData.createdProblemCount === "number" ? userData.createdProblemCount : 0,
      contributionCount:
        typeof userData.contributionCount === "number" ? userData.contributionCount : 0,
    });
    setRatingBreakdown({
      sigma1: breakdown.sigma1,
      sigma2: breakdown.sigma2,
      sigma3: breakdown.sigma3,
      solvedCount: solvedProblems.length,
      createdProblemCount:
        typeof userData.createdProblemCount === "number" ? userData.createdProblemCount : 0,
      contributionCount:
        typeof userData.contributionCount === "number" ? userData.contributionCount : 0,
    });
  };

  const handleRatingRecalculation = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !isOwnProfile || !userData?.id || currentUser.uid !== userData.id) {
      return;
    }

    setIsRecalculatingRating(true);
    setRatingRecalculationMessage(null);
    try {
      const progress = await calculateUserProgress(userData.id, userData, {
        difficultiesByNumber: new Map(
          solvedProblems.map((problem) => [problem.number, problem.difficulty])
        ),
        force: true,
      });

      setRatingBreakdown({
        sigma1: progress.sigma1,
        sigma2: progress.sigma2,
        sigma3: progress.sigma3,
        solvedCount: progress.solvedCount,
        createdProblemCount: progress.createdProblemCount,
        contributionCount: progress.contributionCount,
      });
      setRating(progress.rating);
      setRatingColor(colorForRating(progress.rating));
      setRatingStatus(statusForRating(progress.rating));
      setBadgeIds(progress.badges);
      setRatingCalculationError(false);
      setUserData((current) =>
        current
          ? {
              ...current,
              rating: progress.rating,
              ratingStatus: statusForRating(progress.rating),
              createdProblemCount: progress.createdProblemCount,
              contributionCount: progress.contributionCount,
            }
          : current
      );
      setRatingRecalculationMessage({
        text: t("profile.ratingRecalculated"),
        error: false,
      });
    } catch (recalculationError) {
      console.error("Could not recalculate profile rating:", recalculationError);
      setRatingCalculationError(true);
      setRatingRecalculationMessage({
        text: t("profile.ratingRecalculateError"),
        error: true,
      });
    } finally {
      setIsRecalculatingRating(false);
    }
  };

  const ratedSolvedProblems = useMemo(() => {
    const rows = solvedProblems.map((problem, index) => ({
      ...problem,
      index,
      points: difficultyPoints(problem.difficulty),
    }));
    const topProblemIndexes = new Set(
      [...rows]
        .sort((left, right) => right.points - left.points)
        .slice(0, 100)
        .map((problem) => problem.index)
    );
    return rows
      .map(({ index, ...problem }) => ({
        ...problem,
        contributesToSigma1: topProblemIndexes.has(index),
      }))
      .sort((left, right) => left.number - right.number);
  }, [solvedProblems]);

  if (loading) {
    return <Wrapper>Loading...</Wrapper>;
  }

  if (error) {
    return <Wrapper>{error}</Wrapper>;
  }

  return (
    <Wrapper>
      <SideMenu coinCount={coinCount} />
      <PageContent>
        <ProfileCard>
          <ProfileActions>
            <ActionButton type="button" onClick={() => navigate(`/mypreprints/${userData?.id}`)}>
              Preprints
            </ActionButton>
            {!isOwnProfile && user && (userData?.id || decodedUID) && (
              <>
                {areFriends ? (
                  <ActionButton
                    type="button"
                    disabled={socialBusy}
                    onClick={async () => {
                      const otherUid = userData?.id || decodedUID;
                      setSocialBusy(true);
                      try {
                        const monoidId = await openOrCreateDirectMessage({
                          currentUid: user.uid,
                          otherUid,
                        });
                        navigate(`/monoid/${monoidId}`);
                      } catch (dmError) {
                        alert(
                          dmError instanceof Error && dmError.message === "not-friends"
                            ? t("friends.notFriends")
                            : "Could not start conversation."
                        );
                      } finally {
                        setSocialBusy(false);
                      }
                    }}
                  >
                    {t("friends.dm")}
                  </ActionButton>
                ) : (
                  <ActionButton
                    type="button"
                    disabled={socialBusy || friendRequestPending}
                    onClick={async () => {
                      const otherUid = userData?.id || decodedUID;
                      setSocialBusy(true);
                      try {
                        const me = await resolveUserDocument(user.uid);
                        const other = await resolveUserDocument(otherUid);
                        if (!me || !other) return;
                        await updateDoc(me.ref, { sentFriendRequests: arrayUnion(otherUid) });
                        await updateDoc(other.ref, {
                          acceptedFriendRequests: arrayUnion(user.uid),
                          notifications: arrayUnion({
                            id: `${user.uid}-${Date.now()}`,
                            message: `${me.data()?.nickname || "A user"} has sent you a friend request.`,
                            isFromSystem: false,
                            isRead: false,
                            timestamp: new Date().toISOString(),
                            redirectedTo: "/bonfire",
                          }),
                        });
                        setFriendRequestPending(true);
                        alert(t("friends.requestSent"));
                      } catch (requestError) {
                        console.error("Error sending friend request:", requestError);
                        alert("Could not send friend request.");
                      } finally {
                        setSocialBusy(false);
                      }
                    }}
                  >
                    {friendRequestPending ? t("friends.requestSent") : t("friends.addFriend")}
                  </ActionButton>
                )}
              </>
            )}
            {isOwnProfile && !isEditingNickname && !isChangingPassword && (
              <>
                <QuietButton
                  type="button"
                  onClick={() => {
                    setIsEditingNickname(true);
                    setIsChangingPassword(false);
                    setNewNickname(userData?.nickname || "");
                  }}
                >
                  Edit nickname
                </QuietButton>
                <QuietButton
                  type="button"
                  onClick={() => {
                    setIsChangingPassword(true);
                    setIsEditingNickname(false);
                  }}
                >
                  Change password
                </QuietButton>
                <DangerButton type="button" onClick={() => setShowDeleteAccount(true)}>
                  {t("account.delete")}
                </DangerButton>
              </>
            )}
          </ProfileActions>

          <UserInfo>
            <IdentityRow>
              <Nickname>
                {auth.currentUser ? (
                  <RatedNickname
                    uid={userData?.id}
                    name={userData?.nickname || "No nickname set"}
                  />
                ) : (
                  "Please log in"
                )}
              </Nickname>
              <RatingWithInfo>
                <Rating color={ratingColor}>
                  {rating} · {ratingStatus}
                </Rating>
                <RatingInfoButton
                  type="button"
                  aria-label={t("profile.ratingFormulaTitle")}
                  aria-expanded={isRatingFormulaOpen}
                  aria-controls="profile-rating-formula"
                  onClick={handleToggleRatingFormula}
                >
                  ?
                </RatingInfoButton>
              </RatingWithInfo>
            </IdentityRow>

            <MetaRow>
              {(isOwnProfile || showEmailPublicly(userData?.showEmail)) && userData?.email ? (
                <>
                  <span>{userData.email}</span>
                  {isOwnProfile && !showEmailPublicly(userData.showEmail) && (
                    <HiddenNote>only visible to you</HiddenNote>
                  )}
                </>
              ) : null}
              {isOwnProfile && (
                <ToggleRow>
                  <input
                    type="checkbox"
                    checked={showEmailPublicly(userData?.showEmail)}
                    onChange={(event) => {
                      saveProfilePatch({ showEmail: event.target.checked }).catch((saveError) =>
                        console.error("Error updating email visibility:", saveError)
                      );
                    }}
                  />
                  Show email
                </ToggleRow>
              )}
            </MetaRow>

            {!isOwnProfile &&
              (normalizeAffiliationList(userData?.schools).length > 0 ||
                normalizeAffiliationList(userData?.workplaces).length > 0) && (
                <AffiliationList>
                  {normalizeAffiliationList(userData?.schools).map((school) => (
                    <AffiliationChip key={`school-${school}`}>
                      <SchoolIcon size={15} />
                      <SchoolLabel name={school} />
                    </AffiliationChip>
                  ))}
                  {normalizeAffiliationList(userData?.workplaces).map((workplace) => (
                    <AffiliationChip key={`work-${workplace}`}>
                      <BuildingIcon size={15} />
                      {workplace}
                    </AffiliationChip>
                  ))}
                </AffiliationList>
              )}

            {isOwnProfile && (
              <AffiliationFields
                schools={normalizeAffiliationList(userData?.schools)}
                workplaces={normalizeAffiliationList(userData?.workplaces)}
                onSchoolsChange={(schools) => {
                  saveProfilePatch({ schools }).catch((saveError) =>
                    console.error("Error updating schools:", saveError)
                  );
                }}
                onWorkplacesChange={(workplaces) => {
                  saveProfilePatch({ workplaces }).catch((saveError) =>
                    console.error("Error updating workplaces:", saveError)
                  );
                }}
              />
            )}
          </UserInfo>

          {isOwnProfile && (isEditingNickname || isChangingPassword) && (
            <SettingsWindow>
              {isEditingNickname && (
                <EditPanel>
                  <ChangeNicknameForm onSubmit={handleNicknameChange}>
                    <input
                      type="text"
                      value={newNickname}
                      onChange={(e) => setNewNickname(e.target.value)}
                      placeholder="New nickname"
                      style={{
                        padding: "12px 14px",
                        borderRadius: "12px",
                        border: "1px solid #2f4361",
                        width: "100%",
                        fontSize: "15px",
                        color: "#f7f9fc",
                        background: "rgba(255,255,255,0.05)",
                      }}
                    />
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <ActionButton type="submit">Save nickname</ActionButton>
                      <QuietButton type="button" onClick={() => setIsEditingNickname(false)}>
                        Cancel
                      </QuietButton>
                    </div>
                  </ChangeNicknameForm>
                </EditPanel>
              )}

              {isChangingPassword && (
                <EditPanel>
                  <ChangePasswordForm onSubmit={handlePasswordChange}>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      style={{
                        padding: "12px 14px",
                        borderRadius: "12px",
                        border: "1px solid #2f4361",
                        width: "100%",
                        fontSize: "15px",
                        color: "#f7f9fc",
                        background: "rgba(255,255,255,0.05)",
                      }}
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password"
                      style={{
                        padding: "12px 14px",
                        borderRadius: "12px",
                        border: "1px solid #2f4361",
                        width: "100%",
                        fontSize: "15px",
                        color: "#f7f9fc",
                        background: "rgba(255,255,255,0.05)",
                      }}
                    />
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <ActionButton type="submit">Save password</ActionButton>
                      <QuietButton type="button" onClick={() => setIsChangingPassword(false)}>
                        Cancel
                      </QuietButton>
                    </div>
                  </ChangePasswordForm>
                </EditPanel>
              )}
            </SettingsWindow>
          )}

          {auth.currentUser?.uid === decodedUID && (
            <UserUID>My UID: {auth.currentUser.uid}</UserUID>
          )}
        </ProfileCard>
        {showDeleteAccount && (
          <AccountDeletionDialog
            nickname={userData?.nickname || user?.uid || "account"}
            onClose={() => setShowDeleteAccount(false)}
            onDeleted={() => navigate("/login")}
          />
        )}
        {ratingCalculationError && (
          <RatingFeedback $error role="alert">
            {t("profile.ratingCalculationError")}
          </RatingFeedback>
        )}

        {isRatingFormulaOpen && (
          <RatingPanel id="profile-rating-formula">
            <RatingSectionHeading>
              <div>
                <SolvedSectionTitle>{t("profile.ratingFormulaTitle")}</SolvedSectionTitle>
                <RatingDescription>{t("profile.ratingFormulaDescription")}</RatingDescription>
              </div>
              {isOwnProfile && (
                <ActionButton
                  type="button"
                  onClick={handleRatingRecalculation}
                  disabled={isRecalculatingRating}
                  aria-busy={isRecalculatingRating}
                >
                  {isRecalculatingRating
                    ? t("profile.ratingRecalculating")
                    : t("profile.ratingRecalculate")}
                </ActionButton>
              )}
            </RatingSectionHeading>
            {ratingRecalculationMessage && (
              <RatingFeedback
                $error={ratingRecalculationMessage.error}
                role={ratingRecalculationMessage.error ? "alert" : "status"}
              >
                {ratingRecalculationMessage.text}
              </RatingFeedback>
            )}
            <RatingFormulaBlock>
              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {RATING_FORMULA_LATEX}
              </ReactMarkdown>
            </RatingFormulaBlock>
            {ratingBreakdown && (
              <>
                <RatingSummaryGrid>
                  <RatingMetric>
                    <span>{t("profile.ratingSigma1")}</span>
                    <strong>{ratingBreakdown.sigma1}</strong>
                    <small>{t("profile.ratingSigma1Detail")}</small>
                  </RatingMetric>
                  <RatingMetric>
                    <span>{t("profile.ratingSigma2")}</span>
                    <strong>{ratingBreakdown.sigma2}</strong>
                    <small>
                      {t("profile.ratingSigma2Detail")} (n={ratingBreakdown.solvedCount})
                    </small>
                  </RatingMetric>
                  <RatingMetric>
                    <span>{t("profile.ratingSigma3")}</span>
                    <strong>{ratingBreakdown.sigma3}</strong>
                    <small>
                      {t("profile.ratingSigma3Detail")} (c={ratingBreakdown.createdProblemCount}, v=
                      {ratingBreakdown.contributionCount})
                    </small>
                  </RatingMetric>
                </RatingSummaryGrid>
                <RatingSubheading>{t("profile.ratingDifficultyPoints")}</RatingSubheading>
                <RatingDifficultyLegend>
                  {Object.entries(DIFFICULTY_POINTS).map(([difficulty, points]) => (
                    <RatingDifficultyChip key={difficulty}>
                      {formatDifficultyLabel(difficulty)} · {points}
                    </RatingDifficultyChip>
                  ))}
                </RatingDifficultyLegend>
                <RatingSubheading>{t("profile.ratingProblemBreakdown")}</RatingSubheading>
                {ratedSolvedProblems.length === 0 ? (
                  <div style={{ color: "#cbd5e1" }}>{t("profile.ratingNoSolvedProblems")}</div>
                ) : (
                  <RatingTableScroll>
                    <RatingProblemTable>
                      <thead>
                        <tr>
                          <th>{t("profile.ratingProblem")}</th>
                          <th>{t("profile.ratingDifficulty")}</th>
                          <th>{t("profile.ratingPoints")}</th>
                          <th>σ₁</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ratedSolvedProblems.map((problem) => (
                          <tr key={problem.number}>
                            <td>{problem.name}</td>
                            <td>{formatDifficultyLabel(problem.difficulty)}</td>
                            <td>{problem.points}</td>
                            <td>
                              {problem.contributesToSigma1
                                ? t("profile.ratingInSigma1")
                                : t("profile.ratingOutsideSigma1")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </RatingProblemTable>
                  </RatingTableScroll>
                )}
              </>
            )}
          </RatingPanel>
        )}

        <BottomPanel>
          <BadgeHeader>
            <SolvedSectionTitle>Badges</SolvedSectionTitle>
            <BadgeLink
              to={
                !isOwnProfile && (userData?.id || viewingUid)
                  ? `/badges/${encodeURIComponent(userData?.id || viewingUid)}`
                  : "/badges"
              }
            >
              {t("badges.seeAll")}
            </BadgeLink>
          </BadgeHeader>
          {badgeIds.length === 0 ? (
            <div style={{ color: "#cbd5e1" }}>{t("badges.noneYet")}</div>
          ) : (
            <BadgeGrid>
              {BADGE_CATALOG.filter((badge) => badgeIds.includes(badge.id)).map((badge) => (
                <BadgeCard key={badge.id} $earned>
                  <BadgeName>{badge.name}</BadgeName>
                  <BadgeHint>{badge.description}</BadgeHint>
                </BadgeCard>
              ))}
            </BadgeGrid>
          )}
        </BottomPanel>

        <BottomPanel>
          <SolvedSectionTitle>Solved Problems</SolvedSectionTitle>
          <SortBar>
            {([
              ["difficulty-sn", "Difficulty S→N"],
              ["difficulty-ns", "Difficulty N→S"],
              ["name-az", "Name A→Z"],
              ["name-za", "Name Z→A"],
              ["number-asc", "Number small→big"],
              ["number-desc", "Number big→small"],
            ] as const).map(([value, label]) => (
              <SortChip
                key={value}
                type="button"
                $active={solvedSort === value}
                onClick={() => setSolvedSort(value)}
              >
                {label}
              </SortChip>
            ))}
          </SortBar>
          <SolvedSection>
            {sortedSolvedProblems.length === 0 ? (
              <div style={{ color: '#cbd5e1', fontSize: '18px', lineHeight: 1.6 }}>
                No solved problems yet.
              </div>
            ) : (
              sortedSolvedProblems.map((problem) => (
                <SolvedProblemCard
                  key={problem.number}
                  $glow={DIFFICULTY_COLORS[problem.difficulty] || "#ffffff"}
                  onClick={() => navigate(`/problems/${problem.number}`)}
                  title={`${problem.name} ${formatDifficultyLabel(problem.difficulty)}`}
                >
                  <SolvedProblemName>{problem.name}</SolvedProblemName>
                  <SolvedProblemDifficulty>
                    {formatDifficultyLabel(problem.difficulty)}
                  </SolvedProblemDifficulty>
                </SolvedProblemCard>
              ))
            )}
          </SolvedSection>
        </BottomPanel>
      </PageContent>
    </Wrapper>
  );
};

export default Profile;