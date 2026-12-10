import { FormEvent, useEffect, useState } from "react";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { useLanguage } from "../language";
import { getUserDocument } from "../user-document";
import { recordUserComment } from "../game/user-progress";
import { RatedNickname } from "./rated-nickname";

const REACTIONS = [
  { key: "helpful", emoji: "👍", labelKey: "courses.reactionHelpful" },
  { key: "insight", emoji: "💡", labelKey: "courses.reactionInsight" },
  { key: "love", emoji: "❤️", labelKey: "courses.reactionLove" },
] as const;

type ReactionKey = (typeof REACTIONS)[number]["key"];

type ReactionMap = Record<ReactionKey, string[]>;

type CourseComment = {
  id: string;
  text: string;
  authorUID: string;
  authorName: string;
  createdAt: number;
  reactions: ReactionMap;
};

const Wrap = styled.section`
  margin-top: 22px;
  padding: 18px;
  background: #17191c;
  border: 1px solid #303943;
  border-radius: 10px;
`;

const Heading = styled.h2`
  margin: 0 0 12px;
  color: #fff;
  font-size: 20px;
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
`;

const ReactButton = styled.button<{ $on: boolean }>`
  min-height: 34px;
  padding: 0 10px;
  color: #fff;
  background: ${({ $on }) => ($on ? "#2a4258" : "#111417")};
  border: 1px solid ${({ $on }) => ($on ? "#78a6ce" : "#3a4651")};
  border-radius: 999px;
  font: inherit;
  cursor: pointer;
`;

const List = styled.ul`
  display: grid;
  gap: 10px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
`;

const CommentCard = styled.li`
  padding: 12px;
  background: #111417;
  border: 1px solid #343d46;
  border-radius: 8px;
`;

const CommentMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: baseline;
  margin-bottom: 6px;
  color: #8fa0b0;
  font-size: 12px;
`;

const CommentText = styled.p`
  margin: 0 0 8px;
  color: #e8edf2;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
`;

const Field = styled.textarea`
  min-height: 88px;
  padding: 10px 12px;
  color: #fff;
  background: #111417;
  border: 1px solid #3a4651;
  border-radius: 8px;
  font: inherit;
  resize: vertical;
`;

const Submit = styled.button`
  justify-self: start;
  min-height: 38px;
  padding: 0 14px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 8px;
  font: inherit;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const TextButton = styled.button`
  padding: 0;
  color: #ffb4b4;
  background: none;
  border: 0;
  font: inherit;
  cursor: pointer;
`;

const Empty = styled.p`
  margin: 0 0 14px;
  color: #aab4be;
`;

const ErrorText = styled.p`
  margin: 0;
  color: #ffb4b4;
`;

function emptyReactions(): ReactionMap {
  return { helpful: [], insight: [], love: [] };
}

function parseReactions(raw: unknown): ReactionMap {
  const data = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const reactions = emptyReactions();
  for (const reaction of REACTIONS) {
    const list = data[reaction.key];
    reactions[reaction.key] = Array.isArray(list)
      ? list.filter((uid): uid is string => typeof uid === "string")
      : [];
  }
  return reactions;
}

function ReactionButtons({
  reactions,
  uid,
  onToggle,
}: {
  reactions: ReactionMap;
  uid: string;
  onToggle: (key: ReactionKey) => void;
}) {
  const { t } = useLanguage();
  return (
    <Row>
      {REACTIONS.map((reaction) => {
        const people = reactions[reaction.key];
        const on = people.includes(uid);
        return (
          <ReactButton
            key={reaction.key}
            type="button"
            $on={on}
            aria-pressed={on}
            onClick={() => onToggle(reaction.key)}
          >
            {reaction.emoji} {t(reaction.labelKey)} {people.length > 0 ? people.length : ""}
          </ReactButton>
        );
      })}
    </Row>
  );
}

export default function CourseDiscussion({ courseId }: { courseId: string }) {
  const { t } = useLanguage();
  const uid = auth.currentUser?.uid ?? "";
  const [reactions, setReactions] = useState<ReactionMap>(emptyReactions);
  const [comments, setComments] = useState<CourseComment[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    const courseRef = doc(db, "courses", courseId);
    const commentsQuery = query(
      collection(courseRef, "comments"),
      orderBy("createdAt", "asc")
    );
    const unsubCourse = onSnapshot(courseRef, (snapshot) => {
      setReactions(parseReactions(snapshot.data()?.reactions));
    });
    const unsubComments = onSnapshot(commentsQuery, (snapshot) => {
      setComments(
        snapshot.docs.flatMap((entry) => {
          const data = entry.data();
          const text = typeof data.text === "string" ? data.text : "";
          const authorUID = typeof data.authorUID === "string" ? data.authorUID : "";
          if (!text || !authorUID) return [];
          return [
            {
              id: entry.id,
              text,
              authorUID,
              authorName: typeof data.authorName === "string" ? data.authorName : "user",
              createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
              reactions: parseReactions(data.reactions),
            },
          ];
        })
      );
    });
    return () => {
      unsubCourse();
      unsubComments();
    };
  }, [courseId]);

  const toggle = async (target: "course" | CourseComment, key: ReactionKey) => {
    if (!uid) return;
    const ref =
      target === "course"
        ? doc(db, "courses", courseId)
        : doc(db, "courses", courseId, "comments", target.id);
    const current = target === "course" ? reactions : target.reactions;
    const mine = current[key].includes(uid);
    try {
      await updateDoc(ref, {
        [`reactions.${key}`]: mine ? arrayRemove(uid) : arrayUnion(uid),
      });
    } catch (toggleError) {
      console.error(toggleError);
      setError("Could not save that reaction.");
    }
  };

  const postComment = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!uid || !text || posting) return;
    setPosting(true);
    setError("");
    try {
      const profile = await getUserDocument(uid);
      const authorName =
        typeof profile?.data()?.nickname === "string" && profile.data()?.nickname
          ? profile.data()?.nickname
          : "user";
      await addDoc(collection(db, "courses", courseId, "comments"), {
        text,
        authorUID: uid,
        authorName,
        createdAt: Date.now(),
        reactions: emptyReactions(),
      });
      setDraft("");
      await recordUserComment(uid).catch((error) => console.error(error));
    } catch (postError) {
      console.error(postError);
      setError("Could not post that comment.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <Wrap>
      <Heading>{t("courses.discussion")}</Heading>
      <ReactionButtons
        reactions={reactions}
        uid={uid}
        onToggle={(key) => void toggle("course", key)}
      />
      {comments.length === 0 ? (
        <Empty>{t("courses.noComments")}</Empty>
      ) : (
        <List>
          {comments.map((comment) => (
            <CommentCard key={comment.id}>
              <CommentMeta>
                <RatedNickname uid={comment.authorUID} name={comment.authorName} />
                {comment.createdAt > 0 ? (
                  <time dateTime={new Date(comment.createdAt).toISOString()}>
                    {new Date(comment.createdAt).toLocaleString()}
                  </time>
                ) : null}
                {comment.authorUID === uid ? (
                  <TextButton
                    type="button"
                    onClick={() =>
                      void deleteDoc(doc(db, "courses", courseId, "comments", comment.id))
                    }
                  >
                    {t("courses.deleteComment")}
                  </TextButton>
                ) : null}
              </CommentMeta>
              <CommentText>{comment.text}</CommentText>
              <ReactionButtons
                reactions={comment.reactions}
                uid={uid}
                onToggle={(key) => void toggle(comment, key)}
              />
            </CommentCard>
          ))}
        </List>
      )}
      <Form onSubmit={(event) => void postComment(event)}>
        <Field
          value={draft}
          maxLength={2000}
          placeholder={t("courses.commentPlaceholder")}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Submit type="submit" disabled={posting || draft.trim().length === 0}>
          {t("courses.postComment")}
        </Submit>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Form>
    </Wrap>
  );
}
