
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useParams, useLocation } from "react-router-dom";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  addDoc,
  limit,
  orderBy,
  startAfter,
  DocumentSnapshot,
  DocumentData,
  FieldPath,
} from "firebase/firestore";
import { db, auth } from "../firebase";
import { recordUserComment } from "../game/user-progress";
import styled from "styled-components";
import SideMenu from "./sidemenu";
import { parseAttachments, type Attachment } from "../game/attachments";
import { AttachmentList } from "./attachments";
import { SciCount } from "./sci-count";
import { RatedNickname } from "./rated-nickname";
import { ChatMessageBody } from "./chat-message-body";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";
import { usePageTitle } from "../page-title";

/* =========================================================
   Types
========================================================= */

type ChallengeData = {
  number: number;
  name: string;
  context: string;
  participants: string[];
  exampleAnswer: string;
};

type ReactionKey = "like" | "love" | "laugh" | "surprised" | "celebrate" | "fire";

type Delta = {
  id: string;
  authorId: string;
  authorName: string;
  context: string;
  title: string;
  upvoters: string[];
  downvoters: string[];
  timestamp: string;
  attachments: Attachment[];
  reactions: Partial<Record<ReactionKey, string[]>>;
  reactionNames: Record<string, string>;
  showReactionAuthors: boolean;
};

type ChallengeProps = {
  resourceCollection?: "challenges" | "problems" | "localProblems";
  resourceId?: string;
  embedded?: boolean;
  canViewExampleAnswer?: boolean;
};

const REACTION_CHOICES: { key: ReactionKey; emoji: string }[] = [
  { key: "like", emoji: "👍" },
  { key: "love", emoji: "❤️" },
  { key: "laugh", emoji: "😂" },
  { key: "surprised", emoji: "😮" },
  { key: "celebrate", emoji: "🎉" },
  { key: "fire", emoji: "🔥" },
];

type Comment = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  timestamp: string;
  attachments: Attachment[];
};

/* =========================================================
   Styled Components
========================================================= */

const Container = styled.div`
  padding: 20px;
  max-width: 900px;
  margin: 60px auto 0;
  text-align: center;
  color: white;
`;

const ChallengeHeader = styled.h1`
  font-size: 2.5rem;
  font-weight: bold;
  margin-bottom: 20px;
`;

const ChallengeContent = styled.div`
  font-size: 1.4rem;
  margin-bottom: 30px;
  white-space: pre-wrap;
`;

const Button = styled.button`
  background-color: #5865f2;
  color: white;
  padding: 10px 20px;
  border-radius: 8px;
  margin: 10px;
  border: none;
  cursor: pointer;
  font-weight: bold;

  &:hover {
    background-color: #4752c4;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const DeltaList = styled.div`
  margin-top: 30px;
  position: relative;
`;

const LoadingIndicator = styled.div`
  padding: 25px;
  text-align: center;
  color: #aaa;
  font-size: 14px;
`;

const ErrorIndicator = styled.div`
  padding: 20px;
  margin: 20px 0;
  text-align: center;
  color: #ff7777;
  background: #2a1f1f;
  border-radius: 8px;
`;

const DeltaItem = styled.div`
  background: #444;
  color: #fff;
  padding: 20px;
  border-radius: 8px;
  margin-bottom: 20px;
  text-align: left;
  border-left: 4px solid #7289da;
`;

const AuthorInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;
  margin-bottom: 5px;
`;

const AuthorName = styled.span`
  font-weight: bold;
`;

const Timestamp = styled.span`
  color: #aaa;
`;

const DeltaTitleText = styled.h3`
  margin: 10px 0;
`;

const DeltaContent = styled.div`
  margin: 15px 0;
  line-height: 1.5;
  word-wrap: break-word;
`;

const ReadMoreButton = styled.button`
  background: none;
  border: none;
  color: #5865f2;
  cursor: pointer;
  padding: 0;
  font-weight: bold;

  &:hover {
    text-decoration: underline;
  }
`;

const DeltaRating = styled.span<{ value: number }>`
  color: ${(props) =>
    props.value > 0
      ? "#4CAF50"
      : props.value < 0
      ? "#F44336"
      : "#aaa"};

  font-weight: bold;
`;

const ExpandedDeltaView = styled.div`
  position: fixed;
  top: 60px;
  left: 0;
  right: 0;
  bottom: 0;

  background: rgba(0, 0, 0, 0.7);
  z-index: 1000;

  padding: 40px 20px;
  overflow-y: auto;
  box-sizing: border-box;
`;
const ExpandedContent = styled.div`
  background: #333;
  max-width: 800px;
  margin: 0 auto;
  padding: 30px;
  border-radius: 12px;
  position: relative;
  text-align: left;
`;

const ExitButton = styled.button`
  position: absolute;
  top: 20px;
  right: 20px;
  background: #f04747;
  color: white;
  border: none;
  padding: 10px 15px;
  border-radius: 5px;
  cursor: pointer;
  font-weight: bold;
`;

const VotingSection = styled.div`
  display: flex;
  gap: 15px;
  margin: 20px 0;
  align-items: center;
  flex-wrap: wrap;
`;

const VoteButton = styled.button<{ active?: boolean }>`
  background: ${(props) =>
    props.active ? "#5865f2" : "#4f545c"};

  color: white;
  border: none;
  padding: 8px 15px;
  border-radius: 5px;
  cursor: pointer;

  &:hover {
    background: ${(props) =>
      props.active ? "#4752c4" : "#5d6269"};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const CommentsSection = styled.div`
  margin-top: 28px;
  border-top: 1px solid #3a3a3a;
  padding-top: 18px;
  text-align: left;
`;

const CommentInput = styled.textarea`
  width: 100%;
  max-width: none;
  box-sizing: border-box;
  padding: 12px 14px;
  margin: 0;
  background: #1a1a1a;
  border: 1px solid #3a3a3a;
  color: white;
  border-radius: 12px;
  min-height: 84px;
  font: inherit;
  line-height: 1.45;
  resize: vertical;

  &::placeholder {
    color: #8d8d8d;
  }

  &:focus {
    outline: none;
    border-color: #5865f2;
  }
`;

const CommentBar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
`;

const CommentSubmit = styled.button`
  background: #5865f2;
  color: white;
  padding: 8px 16px;
  border: none;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;

  &:hover {
    background: #4752c4;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const CommentItem = styled.div`
  background: #2a2a2a;
  border: 1px solid #3a3a3a;
  padding: 12px 14px;
  border-radius: 12px;
  margin-bottom: 10px;
`;

const NewDeltaForm = styled.div`
  background: #242424;
  border: 1px solid #3a3a3a;
  padding: 16px;
  border-radius: 16px;
  margin: 24px 0;
  text-align: left;
  box-sizing: border-box;
`;

const FormInput = styled.input`
  width: 100%;
  max-width: none;
  box-sizing: border-box;
  padding: 12px 14px;
  margin-bottom: 10px;
  background: #1a1a1a;
  border: 1px solid #3a3a3a;
  color: white;
  border-radius: 12px;
  font-size: 1rem;
  font-family: inherit;

  &:focus {
    outline: none;
    border-color: #5865f2;
  }
`;

const FormTextarea = styled.textarea`
  width: 100%;
  max-width: none;
  box-sizing: border-box;
  padding: 12px 14px;
  margin-bottom: 10px;
  background: #1a1a1a;
  border: 1px solid #3a3a3a;
  color: white;
  border-radius: 12px;
  min-height: 160px;
  font-size: 1rem;
  font-family: inherit;
  line-height: 1.5;
  resize: vertical;

  &:focus {
    outline: none;
    border-color: #5865f2;
  }
`;

/* =========================================================
   Constants
========================================================= */

const DELTAS_PAGE_SIZE = 20;

/* =========================================================
   Component
========================================================= */

const Challenge: React.FC<ChallengeProps> = ({
  resourceCollection = "challenges",
  resourceId: providedResourceId,
  embedded = false,
  canViewExampleAnswer = false,
}) => {
  const params = useParams<{ number?: string }>();
  const location = useLocation();

  const user = auth.currentUser;

  const challengeNumber =
    params.number ||
    location.pathname.split("/").pop() ||
    null;

  /* -------------------------------------------------------
     Challenge state
  ------------------------------------------------------- */

  const [challenge, setChallenge] =
    useState<ChallengeData | null>(null);
  usePageTitle(embedded ? null : challenge?.name);

  const [challengeId, setChallengeId] =
    useState<string | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [participated, setParticipated] =
    useState(false);

  const [hasSubmittedDelta, setHasSubmittedDelta] =
    useState(false);

  const [showReactionAuthors, setShowReactionAuthors] =
    useState(true);

  const [reactionBusy, setReactionBusy] =
    useState(false);

  const [coinCount, setCoinCount] =
    useState<number | null>(null);

  /* -------------------------------------------------------
     Delta state
  ------------------------------------------------------- */

  const [deltas, setDeltas] =
    useState<Delta[]>([]);

  const [expandedDelta, setExpandedDelta] =
    useState<Delta | null>(null);

  const [deltasLoading, setDeltasLoading] =
    useState(false);

  const [hasMoreDeltas, setHasMoreDeltas] =
    useState(true);

  const [deltaError, setDeltaError] =
    useState<string | null>(null);

  const lastDeltaDocRef =
    useRef<DocumentSnapshot<DocumentData> | null>(null);

  const isLoadingDeltasRef =
    useRef(false);

  /*
   * Keep hasMore in a ref so loadDeltas itself
   * does not need hasMoreDeltas as a dependency.
   *
   * This prevents the first-page loading effect
   * from being recreated every time hasMore changes.
   */
  const hasMoreDeltasRef =
    useRef(true);

  /* -------------------------------------------------------
     Comments
  ------------------------------------------------------- */

  const [comments, setComments] =
    useState<Comment[]>([]);

  const [newComment, setNewComment] =
    useState("");
  /* -------------------------------------------------------
     New Delta
  ------------------------------------------------------- */

  const [showNewDeltaForm, setShowNewDeltaForm] =
    useState(false);

  const [newDeltaTitle, setNewDeltaTitle] =
    useState("");

  const [newDeltaContent, setNewDeltaContent] =
    useState("");
  /* =======================================================
     Get nickname
  ======================================================= */

  const getUserNickname = useCallback(
    async (userId: string): Promise<string> => {
      try {
        const usersQuery = query(
          collection(db, "users"),
          where("id", "==", userId),
          limit(1)
        );

        const snapshot =
          await getDocs(usersQuery);

        if (!snapshot.empty) {
          const data =
            snapshot.docs[0].data();

          return (
            data.nickname ||
            data.displayName ||
            "Anonymous"
          );
        }
      } catch (error) {
        console.error(
          "Error fetching user nickname:",
          error
        );
      }

      return "Anonymous";
    },
    []
  );

  /* =======================================================
     Load Challenge
  ======================================================= */

  useEffect(() => {
    let cancelled = false;

    const loadChallenge = async () => {
      if (!providedResourceId && !challengeNumber) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        let challengeDoc;
        if (providedResourceId) {
          const snapshot = await getDoc(
            doc(db, resourceCollection, providedResourceId)
          );
          if (cancelled) return;
          if (!snapshot.exists()) {
            setChallenge(null);
            setChallengeId(null);
            return;
          }
          challengeDoc = snapshot;
        } else {
          const number = Number(challengeNumber);
          if (!Number.isFinite(number)) {
            throw new Error(`Invalid challenge number: ${challengeNumber}`);
          }
          const snapshot = await getDocs(
            query(
              collection(db, resourceCollection),
              where("number", "==", number),
              limit(1)
            )
          );
          if (cancelled) return;
          if (snapshot.empty) {
            setChallenge(null);
            setChallengeId(null);
            return;
          }
          challengeDoc = snapshot.docs[0];
        }

        const data =
          challengeDoc.data();

        const id =
          challengeDoc.id;

        setChallengeId(id);

        setChallenge({
          number: typeof data.number === "number" ? data.number : 0,
          name: data.name || data.title || "",
          context: data.context || data.statement || "",
          participants:
            Array.isArray(data.participants)
              ? data.participants
              : [],
          exampleAnswer:
            typeof data.exampleAnswer === "string"
              ? data.exampleAnswer
              : "",
        });

        setParticipated(
          Array.isArray(data.participants) &&
            data.participants.includes(
              user?.uid || ""
            )
        );

        /*
         * Reset Delta pagination.
         */
        setDeltas([]);
        setHasSubmittedDelta(false);
        setHasMoreDeltas(true);
        hasMoreDeltasRef.current = true;

        setDeltaError(null);
        lastDeltaDocRef.current = null;

      } catch (error) {
        console.error(
          "Error loading challenge:",
          error
        );

        if (!cancelled) {
          setChallenge(null);
          setChallengeId(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadChallenge();

    return () => {
      cancelled = true;
    };
  }, [
    challengeNumber,
    providedResourceId,
    resourceCollection,
    user?.uid,
  ]);

  useEffect(() => {
    let cancelled = false;
    const checkOwnSubmission = async () => {
      if (!challengeId || !user?.uid) {
        setHasSubmittedDelta(false);
        return;
      }
      try {
        const snapshot = await getDocs(
          query(
            collection(db, resourceCollection, challengeId, "deltas"),
            where("authorId", "==", user.uid),
            limit(1)
          )
        );
        if (!cancelled) setHasSubmittedDelta(!snapshot.empty);
      } catch (error) {
        console.error("Error checking challenge submission:", error);
      }
    };
    void checkOwnSubmission();
    return () => {
      cancelled = true;
    };
  }, [challengeId, resourceCollection, user?.uid]);

  /* =======================================================
     Load Deltas
  ======================================================= */

  const loadDeltas = useCallback(
    async (reset = false) => {
      if (!challengeId) {
        console.warn(
          "Cannot load deltas: challengeId is empty."
        );
        return;
      }

      /*
       * Prevent multiple simultaneous requests.
       */
      if (isLoadingDeltasRef.current) {
        return;
      }

      /*
       * Do not load another page after
       * the last page has been reached.
       */
      if (
        !reset &&
        !hasMoreDeltasRef.current
      ) {
        return;
      }

      isLoadingDeltasRef.current = true;
      setDeltasLoading(true);
      setDeltaError(null);

      try {
        const deltasCollection =
          collection(
            db,
            resourceCollection,
            challengeId,
            "deltas"
          );

        let deltaQuery;

        /* -------------------------------------------------
           FIRST PAGE
        ------------------------------------------------- */

        if (reset) {
          deltaQuery = query(
            deltasCollection,
            orderBy(
              "timestamp",
              "desc"
            ),
            limit(DELTAS_PAGE_SIZE)
          );
        }

        /* -------------------------------------------------
           NEXT PAGE
        ------------------------------------------------- */

        else {
          const lastDoc =
            lastDeltaDocRef.current;

          if (!lastDoc) {
            console.warn(
              "No last delta document exists."
            );

            return;
          }

          deltaQuery = query(
            deltasCollection,
            orderBy(
              "timestamp",
              "desc"
            ),
            startAfter(lastDoc),
            limit(DELTAS_PAGE_SIZE)
          );
        }

        console.log(
          reset
            ? "Loading first page of deltas..."
            : "Loading next page of deltas..."
        );

        console.log(
          "challengeId:",
          challengeId
        );

        const snapshot =
          await getDocs(deltaQuery);

        console.log(
          "Loaded delta documents:",
          snapshot.size
        );

        /*
         * No documents returned.
         */
        if (snapshot.empty) {
          if (reset) {
            setDeltas([]);
          }

          setHasMoreDeltas(false);
          hasMoreDeltasRef.current = false;

          return;
        }

        /*
         * Save cursor BEFORE processing.
         */
        lastDeltaDocRef.current =
          snapshot.docs[
            snapshot.docs.length - 1
          ];

        /*
         * Convert Firestore documents.
         *
         * IMPORTANT:
         * New Delta documents contain authorName.
         * This avoids needing to read another user's
         * private users document just to display a name.
         */
        const deltaData: Delta[] =
          snapshot.docs.map(
            (deltaDoc) => {
              const data =
                deltaDoc.data();

              const authorId =
                data.authorId || "";

              const authorName =
                data.authorName ||
                "Anonymous";

              return {
                id: deltaDoc.id,
                authorId,
                authorName,
                context:
                  data.context || "",
                title:
                  data.title || "",

                upvoters:
                  Array.isArray(
                    data.upvoters
                  )
                    ? data.upvoters
                    : [],

                downvoters:
                  Array.isArray(
                    data.downvoters
                  )
                    ? data.downvoters
                    : [],

                reactions:
                  data.reactions && typeof data.reactions === "object"
                    ? data.reactions
                    : {},

                reactionNames:
                  data.reactionNames && typeof data.reactionNames === "object"
                    ? data.reactionNames
                    : {},

                showReactionAuthors:
                  data.showReactionAuthors !== false,

                timestamp:
                  data.timestamp ||
                  new Date(
                    0
                  ).toISOString(),
                attachments:
                  parseAttachments(
                    data.attachments
                  ),
              };
            }
          );

        /*
         * Update list.
         */
        if (reset) {
          setDeltas(deltaData);
        } else {
          setDeltas((previous) => {
            const existingIds =
              new Set(
                previous.map(
                  (d) => d.id
                )
              );

            const newItems =
              deltaData.filter(
                (d) =>
                  !existingIds.has(
                    d.id
                  )
              );

            return [
              ...previous,
              ...newItems,
            ];
          });
        }

        /*
         * If fewer than PAGE_SIZE were returned,
         * this is the last page.
         */
        const more =
          snapshot.size ===
          DELTAS_PAGE_SIZE;

        setHasMoreDeltas(more);
        hasMoreDeltasRef.current = more;

      } catch (error: any) {
        console.error(
          "Error loading deltas:",
          error
        );

        setDeltaError(
          error?.message ||
            "Failed to load deltas."
        );
      } finally {
        isLoadingDeltasRef.current = false;
        setDeltasLoading(false);
      }
    },
    [
      challengeId,
      resourceCollection,
    ]
  );

  /* =======================================================
     Load first page after challengeId is available
  ======================================================= */

  useEffect(() => {
    if (!challengeId) {
      return;
    }

    setDeltas([]);
    setHasMoreDeltas(true);
    hasMoreDeltasRef.current = true;

    setDeltaError(null);

    lastDeltaDocRef.current = null;

    loadDeltas(true);
  }, [
    challengeId,
    loadDeltas,
  ]);

  /* =======================================================
     Infinite Scroll
  ======================================================= */

  useEffect(() => {
    const handleScroll = () => {
      if (
        isLoadingDeltasRef.current
      ) {
        return;
      }

      if (!hasMoreDeltas) {
        return;
      }

      const scrollTop =
        window.scrollY ||
        document.documentElement
          .scrollTop;

      const viewportHeight =
        window.innerHeight;

      const documentHeight =
        document.documentElement
          .scrollHeight;

      const distanceFromBottom =
        documentHeight -
        (scrollTop +
          viewportHeight);

      /*
       * Start loading when 500px remain.
       */
      if (
        distanceFromBottom <= 500
      ) {
        loadDeltas(false);
      }
    };

    window.addEventListener(
      "scroll",
      handleScroll,
      { passive: true }
    );

    return () => {
      window.removeEventListener(
        "scroll",
        handleScroll
      );
    };
  }, [
    loadDeltas,
    hasMoreDeltas,
  ]);

  /* =======================================================
     Participate
  ======================================================= */

  const handleParticipate =
    async () => {
      if (
        !challenge ||
        !challengeId ||
        !user
      ) {
        return;
      }

      try {
        const challengeRef =
          doc(
            db,
            resourceCollection,
            challengeId
          );

        await updateDoc(
          challengeRef,
          {
            participants:
              arrayUnion(user.uid),
          }
        );

        setParticipated(true);

        setChallenge(
          (previous) =>
            previous
              ? {
                  ...previous,
                  participants: [
                    ...previous.participants,
                    user.uid,
                  ],
                }
              : previous
        );
      } catch (error) {
        console.error(
          "Failed to participate:",
          error
        );
      }
    };

  const handleReaction = async (
    delta: Delta,
    reactionKey: ReactionKey
  ) => {
    if (!user?.uid || !challengeId || delta.authorId === user.uid || reactionBusy) {
      return;
    }

    const alreadyReacted = (delta.reactions[reactionKey] || []).includes(user.uid);
    setReactionBusy(true);
    try {
      const reactionName = alreadyReacted
        ? null
        : (await getUserNickname(user.uid)).slice(0, 40);
      const deltaRef = doc(db, resourceCollection, challengeId, "deltas", delta.id);
      if (reactionName) {
        await updateDoc(
          deltaRef,
          new FieldPath("reactions", reactionKey),
          arrayUnion(user.uid),
          new FieldPath("reactionNames", user.uid),
          reactionName
        );
      } else {
        await updateDoc(
          deltaRef,
          new FieldPath("reactions", reactionKey),
          arrayRemove(user.uid)
        );
      }

      const nextReactors = alreadyReacted
        ? (delta.reactions[reactionKey] || []).filter((uid) => uid !== user.uid)
        : [...(delta.reactions[reactionKey] || []), user.uid];
      const nextReactions = {
        ...delta.reactions,
        [reactionKey]: nextReactors,
      };
      const nextReactionNames = reactionName
        ? { ...delta.reactionNames, [user.uid]: reactionName }
        : delta.reactionNames;
      setDeltas((previous) =>
        previous.map((entry) =>
          entry.id === delta.id
            ? {
                ...entry,
                reactions: nextReactions,
                reactionNames: nextReactionNames,
              }
            : entry
        )
      );
      setExpandedDelta((previous) =>
        previous?.id === delta.id
          ? {
              ...previous,
              reactions: nextReactions,
              reactionNames: nextReactionNames,
            }
          : previous
      );
    } catch (error) {
      console.error("Error saving reaction:", error);
      alert("Could not save your reaction. Please try again.");
    } finally {
      setReactionBusy(false);
    }
  };

  const renderReactions = (delta: Delta) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        flexWrap: "wrap",
        marginTop: "10px",
      }}
    >
      {REACTION_CHOICES.map(({ key, emoji }) => {
        const reactors = delta.reactions[key] || [];
        return (
          <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <button
              type="button"
              onClick={() => void handleReaction(delta, key)}
              disabled={!user || user.uid === delta.authorId || reactionBusy}
              aria-label={`${emoji} reaction (${reactors.length})`}
              style={{
                color: "white",
                background: user && reactors.includes(user.uid) ? "#5865f2" : "#333",
                border: "1px solid #666",
                borderRadius: 16,
                padding: "4px 9px",
                cursor: user && user.uid !== delta.authorId ? "pointer" : "default",
              }}
            >
              {emoji} {reactors.length}
            </button>
            {delta.showReactionAuthors && reactors.length > 0 && (
              <details>
                <summary style={{ cursor: "pointer", fontSize: 12 }}>Who reacted</summary>
                <div style={{ display: "grid", gap: 3, marginTop: 4 }}>
                  {reactors.map((uid) => (
                    <RatedNickname
                      key={uid}
                      uid={uid}
                      name={delta.reactionNames[uid] || uid.slice(0, 8)}
                    />
                  ))}
                </div>
              </details>
            )}
          </span>
        );
      })}
    </div>
  );

  /* =======================================================
     Vote
  ======================================================= */

  const handleVote = async (
    isUpvote: boolean
  ) => {
    if (
      !expandedDelta?.id ||
      !challengeId ||
      !user?.uid
    ) {
      return;
    }

    const deltaId =
      expandedDelta.id;

    const uid =
      user.uid;

    let newUpvoters: string[] =
      [];

    let newDownvoters: string[] =
      [];

    /*
     * Calculate new local state.
     */
    setExpandedDelta(
      (previous) => {
        if (!previous) {
          return previous;
        }

        let upvoters = [
          ...previous.upvoters,
        ];

        let downvoters = [
          ...previous.downvoters,
        ];

        if (isUpvote) {
          if (
            upvoters.includes(uid)
          ) {
            upvoters =
              upvoters.filter(
                (id) =>
                  id !== uid
              );
          } else {
            upvoters.push(uid);

            downvoters =
              downvoters.filter(
                (id) =>
                  id !== uid
              );
          }
        } else {
          if (
            downvoters.includes(uid)
          ) {
            downvoters =
              downvoters.filter(
                (id) =>
                  id !== uid
              );
          } else {
            downvoters.push(uid);

            upvoters =
              upvoters.filter(
                (id) =>
                  id !== uid
              );
          }
        }

        newUpvoters =
          upvoters;

        newDownvoters =
          downvoters;

        return {
          ...previous,
          upvoters,
          downvoters,
        };
      }
    );

    /*
     * Keep list synchronized.
     */
    setDeltas(
      (previous) =>
        previous.map(
          (delta) =>
            delta.id === deltaId
              ? {
                  ...delta,
                  upvoters:
                    newUpvoters,
                  downvoters:
                    newDownvoters,
                }
              : delta
        )
    );

    try {
      const deltaRef =
        doc(
          db,
          resourceCollection,
          challengeId,
          "deltas",
          deltaId
        );

      await updateDoc(
        deltaRef,
        {
          upvoters: isUpvote
            ? arrayUnion(uid)
            : arrayRemove(uid),

          downvoters: isUpvote
            ? arrayRemove(uid)
            : arrayUnion(uid),
        }
      );
    } catch (error) {
      console.error(
        "Error voting:",
        error
      );
    }
  };

  /* =======================================================
     Comments
  ======================================================= */

  useEffect(() => {
    let cancelled = false;

    const loadComments =
      async () => {
        if (
          !expandedDelta?.id ||
          !challengeId
        ) {
          setComments([]);
          return;
        }

        try {
          const commentsRef =
            collection(
              db,
              resourceCollection,
              challengeId,
              "deltas",
              expandedDelta.id,
              "comments"
            );

          const snapshot =
            await getDocs(
              commentsRef
            );

          const commentsData:
            Comment[] =
            snapshot.docs.map(
              (commentDoc) => {
                const data =
                  commentDoc.data();

                return {
                  id: commentDoc.id,

                  authorId:
                    data.authorId ||
                    "",

                  /*
                   * New comments store authorName
                   * directly.
                   */
                  authorName:
                    data.authorName ||
                    "Anonymous",

                  content:
                    data.content ||
                    "",

                  timestamp:
                    data.timestamp ||
                    new Date(
                      0
                    ).toISOString(),
                  attachments:
                    parseAttachments(
                      data.attachments
                    ),
                };
              }
            );

          if (!cancelled) {
            setComments(
              commentsData
            );
          }
        } catch (error) {
          console.error(
            "Error loading comments:",
            error
          );
        }
      };

    loadComments();

    return () => {
      cancelled = true;
    };
  }, [
    expandedDelta?.id,
    challengeId,
    resourceCollection,
  ]);

  /* =======================================================
     Submit Comment
  ======================================================= */

  const handleCommentSubmit =
    async () => {
      if (
        !newComment.trim() ||
        !user ||
        !expandedDelta?.id ||
        !challengeId
      ) {
        return;
      }
      try {
        /*
         * Get the current user's nickname.
         *
         * This is allowed because this is the
         * currently authenticated user's document.
         */
        const authorName =
          await getUserNickname(
            user.uid
          );

        const commentData = {
          authorId: user.uid,
          authorName,
          content:
            newComment.trim(),
          timestamp:
            new Date().toISOString(),
          attachments: [],
        };

        const commentsRef =
          collection(
            db,
            resourceCollection,
            challengeId,
            "deltas",
            expandedDelta.id,
            "comments"
          );

        const docRef =
          await addDoc(
            commentsRef,
            commentData
          );
        await recordUserComment(user.uid).catch((error) => console.error(error));

        setComments(
          (previous) => [
            ...previous,
            {
              ...commentData,
              id: docRef.id,
            },
          ]
        );

        setNewComment("");

      } catch (error) {
        console.error(
          "Error adding comment:",
          error
        );
      }
    };

  /* =======================================================
     Submit Delta
  ======================================================= */

  const handleSubmitDelta =
    async () => {
      if (
        !newDeltaTitle.trim() ||
        !newDeltaContent.trim() ||
        !user ||
        !challengeId
      ) {
        return;
      }

      const title =
        newDeltaTitle.trim();

      const content =
        newDeltaContent.trim();

      if (
        title.length < 5 ||
        title.length > 50
      ) {
        alert(
          "Title must be between 5 and 50 characters"
        );

        return;
      }

      try {
        /*
         * Get author's public display name
         * while reading the current user's own
         * user document.
         */
        const authorName =
          await getUserNickname(
            user.uid
          );

        const deltasRef =
          collection(
            db,
            resourceCollection,
            challengeId,
            "deltas"
          );

        /*
         * Store authorName directly in the Delta.
         *
         * This is important because other users
         * may read the Delta but are not allowed
         * to read arbitrary private users documents.
         */
        const deltaData = {
          authorId: user.uid,
          authorName,

          title,
          context: content,

          timestamp:
            new Date().toISOString(),

          upvoters: [],
          downvoters: [],
          reactions: {},
          reactionNames: {},
          showReactionAuthors,
          attachments: [],
        };

        const docRef =
          await addDoc(
            deltasRef,
            deltaData
          );

        const newDelta: Delta = {
          id: docRef.id,

          authorId:
            user.uid,

          authorName,

          title,

          context:
            content,

          timestamp:
            deltaData.timestamp,

          upvoters: [],
          downvoters: [],
          reactions: {},
          reactionNames: {},
          showReactionAuthors,
          attachments: [],
        };

        /*
         * Add the new Delta to the top
         * immediately.
         */
        setDeltas(
          (previous) => [
            newDelta,
            ...previous,
          ]
        );

        /*
         * Clear form.
         */
        setNewDeltaTitle("");
        setNewDeltaContent("");
        setShowNewDeltaForm(false);
        setHasSubmittedDelta(true);
        setShowReactionAuthors(true);

      } catch (error) {
        console.error(
          "Failed to submit delta:",
          error
        );

        alert(
          "Failed to submit Delta. Please try again."
        );
      }
    };

  /* =======================================================
     Coin count
  ======================================================= */

  useEffect(() => {
    const loadCoins =
      async () => {
        if (!user) {
          setCoinCount(null);
          return;
        }

        try {
          const usersQuery =
            query(
              collection(
                db,
                "users"
              ),
              where(
                "id",
                "==",
                user.uid
              ),
              limit(1)
            );

          const snapshot =
            await getDocs(
              usersQuery
            );

          if (
            !snapshot.empty
          ) {
            const data =
              snapshot.docs[0].data();

            setCoinCount(
              data.coins ?? 0
            );
          } else {
            setCoinCount(0);
          }

        } catch (error) {
          console.error(
            "Error fetching coin count:",
            error
          );

          setCoinCount(0);
        }
      };

    loadCoins();
  }, [
    user?.uid,
  ]);

  /* =======================================================
     Loading / Not Found
  ======================================================= */

  if (loading) {
    return (
      <Container style={embedded ? { margin: "20px auto 0", padding: 0 } : undefined}>
        Loading challenge...
      </Container>
    );
  }

  if (
    !challenge ||
    !challengeId
  ) {
    return (
      <Container style={embedded ? { margin: "20px auto 0", padding: 0 } : undefined}>
        Challenge not found
      </Container>
    );
  }

  const containerStyle = embedded
    ? { margin: "20px auto 0", padding: 0 }
    : undefined;

  /* =======================================================
     Render
  ======================================================= */

  return (
    <Container style={containerStyle}>
      {!embedded && <SideMenu coinCount={coinCount} />}

      <ChallengeHeader>
        {challenge.number > 0 ? `${challenge.number}: ` : ""}
        {challenge.name}
      </ChallengeHeader>

      <ChallengeContent>
        {challenge.context}
      </ChallengeContent>

      {(canViewExampleAnswer || hasSubmittedDelta) && challenge.exampleAnswer.trim() && (
        <div
          style={{
            margin: "0 auto 24px",
            padding: "16px",
            maxWidth: "760px",
            textAlign: "left",
            background: "#263340",
            border: "1px solid #43576b",
            borderRadius: "8px",
          }}
        >
          <h2 style={{ margin: "0 0 8px" }}>Example answer</h2>
          <ChatMessageBody content={challenge.exampleAnswer} />
        </div>
      )}

      {/* =================================================
          Participate
      ================================================= */}

      {!participated && user && (
        <Button
          onClick={
            handleParticipate
          }
        >
          Participate
        </Button>
      )}

      {/* =================================================
          Login / participation notice
      ================================================= */}

      {!user && (
        <div
          style={{
            color: "#aaa",
            marginBottom: "10px",
          }}
        >
          Sign in to participate,
          vote, comment, or write
          a Delta.
        </div>
      )}

      {/* =================================================
          New Delta Button
      ================================================= */}

      {participated && (
        <Button onClick={() => {
          setShowReactionAuthors(true);
          setShowNewDeltaForm(true);
        }}>
          Write New Delta
        </Button>
      )}

      {/* =================================================
          New Delta Form
      ================================================= */}

      {participated &&
        showNewDeltaForm && (
          <NewDeltaForm>
            <FormInput
              placeholder="Title (5-50 characters)"
              value={
                newDeltaTitle
              }
              onChange={(event) =>
                setNewDeltaTitle(
                  event.target.value
                )
              }
              maxLength={50}
            />

            <FormTextarea
              placeholder="Your delta content..."
              value={
                newDeltaContent
              }
              onChange={(event) =>
                setNewDeltaContent(
                  event.target.value
                )
              }
            />
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                textAlign: "left",
                color: "#ddd",
              }}
            >
              <input
                type="checkbox"
                checked={showReactionAuthors}
                onChange={(event) => setShowReactionAuthors(event.target.checked)}
              />
              Show who reacted to this post
            </label>
            <div
              style={{
                display: "flex",
                gap: "10px",
                flexWrap:
                  "wrap",
              }}
            >
              <Button
                onClick={
                  handleSubmitDelta
                }
                disabled={
                  newDeltaTitle
                    .trim()
                    .length < 5 ||
                  newDeltaTitle
                    .trim()
                    .length > 50 ||
                  !newDeltaContent.trim()
                }
              >
                Submit Delta
              </Button>

              <Button
                onClick={() => {
                  setShowNewDeltaForm(
                    false
                  );
                }}
                style={{
                  background:
                    "#f04747",
                }}
              >
                Cancel
              </Button>
            </div>
          </NewDeltaForm>
        )}

      {/* =================================================
          Delta List

          IMPORTANT:
          This is OUTSIDE the participated condition.

          Therefore anyone can read Delta.
      ================================================= */}

      <DeltaList>
        {deltas.map((delta) => {
          const rating =
            delta.upvoters.length -
            delta.downvoters.length;

          return (
            <DeltaItem
              key={delta.id}
            >
              <AuthorInfo>
                <AuthorName>
                  <RatedNickname uid={delta.authorId} name={delta.authorName} />
                </AuthorName>

                <Timestamp>
                  {new Date(
                    delta.timestamp
                  ).toLocaleString()}
                </Timestamp>
              </AuthorInfo>

              <DeltaTitleText>
                {delta.title}
              </DeltaTitleText>

              <DeltaContent>
                {delta.context.length >
                100
                  ? `${delta.context.substring(
                      0,
                      100
                    )}...`
                  : delta.context}
              </DeltaContent>

              <div
                style={{
                  display: "flex",
                  alignItems:
                    "center",
                  gap: "15px",
                  flexWrap:
                    "wrap",
                }}
              >
                <ReadMoreButton
                  onClick={() =>
                    setExpandedDelta(
                      delta
                    )
                  }
                >
                  View more
                </ReadMoreButton>

                <DeltaRating
                  value={rating}
                >
                  Rating: <SciCount value={rating} />
                </DeltaRating>
              </div>
              {renderReactions(delta)}
            </DeltaItem>
          );
        })}

        {/* =================================================
            Loading State
        ================================================= */}

        {deltasLoading && (
          <LoadingIndicator>
            Loading more deltas...
          </LoadingIndicator>
        )}

        {/* =================================================
            Error State
        ================================================= */}

        {!deltasLoading &&
          deltaError && (
            <ErrorIndicator>
              <div>
                Failed to load
                deltas.
              </div>

              <div
                style={{
                  marginTop:
                    "8px",
                  fontSize:
                    "12px",
                }}
              >
                {deltaError}
              </div>

              <Button
                onClick={() => {
                  /*
                   * If there are no currently
                   * loaded Deltas, retry the first page.
                   */
                  if (
                    deltas.length ===
                    0
                  ) {
                    lastDeltaDocRef.current =
                      null;

                    setHasMoreDeltas(
                      true
                    );

                    hasMoreDeltasRef.current =
                      true;

                    loadDeltas(
                      true
                    );
                  } else {
                    loadDeltas(
                      false
                    );
                  }
                }}
                style={{
                  marginTop:
                    "10px",
                }}
              >
                Retry
              </Button>
            </ErrorIndicator>
          )}

        {/* =================================================
            End of list
        ================================================= */}

        {!deltasLoading &&
          !deltaError &&
          !hasMoreDeltas &&
          deltas.length > 0 && (
            <LoadingIndicator>
              All deltas loaded.
            </LoadingIndicator>
          )}

        {/* =================================================
            Empty
        ================================================= */}

        {!deltasLoading &&
          !deltaError &&
          deltas.length === 0 && (
            <LoadingIndicator>
              No deltas yet.
            </LoadingIndicator>
          )}
      </DeltaList>

      {/* =================================================
          Expanded Delta
      ================================================= */}

      {expandedDelta && (
        <ExpandedDeltaView>
          <ExpandedContent>
            <ExitButton
              onClick={() =>
                setExpandedDelta(
                  null
                )
              }
            >
              Exit Delta
            </ExitButton>

            <AuthorInfo>
              <AuthorName>
                <RatedNickname
                  uid={expandedDelta.authorId}
                  name={expandedDelta.authorName}
                />
              </AuthorName>

              <Timestamp>
                {new Date(
                  expandedDelta.timestamp
                ).toLocaleString()}
              </Timestamp>
            </AuthorInfo>

            <h2>
              {
                expandedDelta.title
              }
            </h2>

            <div
              style={{
                margin:
                  "20px 0",
                whiteSpace:
                  "pre-wrap",
              }}
            >
              {
                expandedDelta.context
              }
              <AttachmentList
                attachments={
                  expandedDelta.attachments
                }
              />
            </div>
            {renderReactions(expandedDelta)}

            {/* =================================================
                Voting
            ================================================= */}

            <VotingSection>
              <VoteButton
                onClick={() =>
                  handleVote(
                    true
                  )
                }
                active={
                  !!user &&
                  expandedDelta.upvoters.includes(
                    user.uid
                  )
                }
                disabled={!user}
              >
                ↑ Upvote (
                <SciCount
                  value={
                    expandedDelta
                      .upvoters
                      .length
                  }
                />
                )
              </VoteButton>

              <VoteButton
                onClick={() =>
                  handleVote(
                    false
                  )
                }
                active={
                  !!user &&
                  expandedDelta.downvoters.includes(
                    user.uid
                  )
                }
                disabled={!user}
              >
                ↓ Downvote (
                <SciCount
                  value={
                    expandedDelta
                      .downvoters
                      .length
                  }
                />
                )
              </VoteButton>

              <div>
                Rating:{" "}
                <SciCount
                  value={
                    expandedDelta
                      .upvoters
                      .length -
                    expandedDelta
                      .downvoters
                      .length
                  }
                />
              </div>
            </VotingSection>

            {/* =================================================
                Comments
            ================================================= */}

            <CommentsSection>
              {comments.map(
                (comment) => (
                  <CommentItem
                    key={
                      comment.id
                    }
                  >
                    <AuthorInfo>
                      <AuthorName>
                        <RatedNickname
                          uid={comment.authorId}
                          name={comment.authorName}
                        />
                      </AuthorName>

                      <Timestamp>
                        {new Date(
                          comment.timestamp
                        ).toLocaleString()}
                      </Timestamp>
                    </AuthorInfo>

                    <div
                      style={{
                        margin: "8px 0 0",
                      }}
                    >
                      <ChatMessageBody content={comment.content} />
                    </div>
                    <AttachmentList
                      attachments={
                        comment.attachments
                      }
                    />
                  </CommentItem>
                )
              )}

              {comments.length ===
                0 && (
                <div
                  style={{
                    color:
                      "#888",
                    marginBottom:
                      "15px",
                  }}
                >
                  No comments yet.
                </div>
              )}

              {user && (
                <>
                  <CommentInput
                    placeholder="Write a comment"
                    value={
                      newComment
                    }
                    onChange={(
                      event
                    ) =>
                      setNewComment(
                        event
                          .target
                          .value
                      )
                    }
                  />
                  <CommentBar>
                    <AttachProblemWidget
                      onAttach={(problem) =>
                        setNewComment((current) =>
                          appendProblemLink(current, problem)
                        )
                      }
                    />
                    <CommentSubmit
                      onClick={
                        handleCommentSubmit
                      }
                      disabled={
                        !newComment.trim()
                      }
                    >
                      Post Comment
                    </CommentSubmit>
                  </CommentBar>
                </>
              )}
            </CommentsSection>
          </ExpandedContent>
        </ExpandedDeltaView>
      )}
    </Container>
  );
};

export default Challenge;

