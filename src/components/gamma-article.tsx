import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import styled from "styled-components";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import { recordUserComment } from "../game/user-progress";
import { isBanned, isOwner, isStaff, type GammaPerson } from "../game/gammas";
import { NameWithRole } from "./gamma-roles";
import { joinGamma, loadPeople } from "../game/gamma-people";
import { parseAttachments } from "../game/attachments";
import { AttachmentList } from "./attachments";
import { SciCount } from "./sci-count";
import { ChatMessageBody } from "./chat-message-body";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";
import { articleFromData, type ForumArticle } from "../game/gamma-articles";
import { useLanguage } from "../language";
import { LARGE_PUBLIC_ROOM, rejectEditLink, rejectEditLinkPaste } from "../game/edit-link-guard";
import { usePageTitle } from "../page-title";

type VoteDir = "up" | "down" | null;

type Comment = {
  id: string;
  text: string;
  authorUID: string;
  authorNickname: string;
  timestamp: string;
  attachments: ReturnType<typeof parseAttachments>;
};

const Page = styled.main`
  width: min(860px, calc(100% - 32px));
  margin: 84px auto 48px;
  color: white;
`;

const Back = styled(Link)`
  color: #1d9bf0;
  text-decoration: none;
`;

const ArticleCard = styled.article`
  margin-top: 16px;
  padding: 18px 20px;
  background: #161616;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
`;

const Headline = styled.h1`
  margin: 0 0 10px;
  font-size: 28px;
  line-height: 1.3;
`;

const Meta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: #9aa4af;
  font-size: 13px;
  line-height: 18px;
  margin-bottom: 16px;
`;

const Body = styled.div`
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.6;
  margin-bottom: 16px;
`;

const Votes = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 20px 0 8px;
`;

const VoteButton = styled.button<{ $active?: boolean; $down?: boolean }>`
  min-width: 120px;
  border: 1px solid ${({ $active, $down }) => ($active ? ($down ? "#c0392b" : "#1d9bf0") : "#3a3a3a")};
  background: ${({ $active, $down }) => ($active ? ($down ? "#3a1515" : "#143044") : "#1a1a1a")};
  color: white;
  border-radius: 12px;
  padding: 10px 12px;
  cursor: pointer;
  font-weight: 700;
`;

const Score = styled.div`
  min-width: 88px;
  text-align: center;
  font-weight: 700;
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
  margin-top: 16px;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 96px;
  padding: 12px;
  border: 1px solid #3a3a3a;
  border-radius: 12px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;

const Button = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  background: #1d9bf0;
  color: white;
  font-weight: 700;
  cursor: pointer;
  justify-self: start;
`;

const Ghost = styled.button`
  border: 0;
  background: #222;
  color: #ddd;
  border-radius: 999px;
  padding: 6px 10px;
  cursor: pointer;
`;

const CommentCard = styled.div`
  margin-top: 10px;
  padding: 12px;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 12px;
`;

const CommentsHead = styled.h2`
  margin: 24px 0 8px;
  font-size: 18px;
`;

export default function GammaArticle() {
  const { t } = useLanguage();
  const { gammaId, forumId, postId } = useParams<{
    gammaId: string;
    forumId: string;
    postId: string;
  }>();
  const [gammaName, setGammaName] = useState("Gamma");
  const [forumName, setForumName] = useState("Forum");
  const [ownerUID, setOwnerUID] = useState("");
  const [article, setArticle] = useState<ForumArticle | null>(null);
  usePageTitle(article?.title);
  const [comments, setComments] = useState<Comment[]>([]);
  const [people, setPeople] = useState<Record<string, GammaPerson>>({});
  const [vote, setVote] = useState<VoteDir>(null);
  const [commentText, setCommentText] = useState("");
  const [error, setError] = useState("");
  const user = auth.currentUser;

  useEffect(() => {
    if (!gammaId || !forumId || !postId) return;
    const postRef = doc(db, "gammas", gammaId, "forums", forumId, "posts", postId);

    getDoc(doc(db, "gammas", gammaId)).then((snapshot) => {
      if (!snapshot.exists()) return;
      setGammaName(snapshot.data().name || "Gamma");
      setOwnerUID(snapshot.data().ownerUID || "");
    });
    getDoc(doc(db, "gammas", gammaId, "forums", forumId)).then((snapshot) => {
      if (snapshot.exists()) setForumName(snapshot.data().name || "Forum");
    });
    loadPeople(gammaId).then(setPeople).catch((loadError) => console.error(loadError));

    const seenKey = `gamma-view-${gammaId}-${forumId}-${postId}`;
    if (!sessionStorage.getItem(seenKey)) {
      sessionStorage.setItem(seenKey, "1");
      updateDoc(postRef, { views: increment(1) }).catch(() => undefined);
    }

    const unsubPost = onSnapshot(postRef, (snapshot) => {
      if (!snapshot.exists()) {
        setError("This article was not found.");
        setArticle(null);
        return;
      }
      setArticle(articleFromData(snapshot.id, snapshot.data()));
    });

    const unsubComments = onSnapshot(
      query(collection(postRef, "comments"), orderBy("timestamp", "asc")),
      (snapshot) => {
        setComments(
          snapshot.docs.map((entry) => ({
            id: entry.id,
            text: entry.data().text || "",
            authorUID: entry.data().authorUID || "",
            authorNickname: entry.data().authorNickname || "user",
            timestamp: entry.data().timestamp || "",
            attachments: parseAttachments(entry.data().attachments),
          }))
        );
      }
    );

    const current = auth.currentUser;
    let unsubVote: () => void = () => undefined;
    if (current) {
      unsubVote = onSnapshot(doc(postRef, "votes", current.uid), (snapshot) => {
        const dir = snapshot.data()?.dir;
        setVote(dir === "up" || dir === "down" ? dir : null);
      });
    }

    return () => {
      unsubPost();
      unsubComments();
      unsubVote();
    };
  }, [gammaId, forumId, postId]);

  const banned = isBanned(people, user?.uid);
  const staff =
    isStaff(people, user?.uid) || user?.uid === ownerUID || isOwner(people, user?.uid);

  const castVote = async (dir: "up" | "down") => {
    const current = auth.currentUser;
    if (!current || !gammaId || !forumId || !postId) {
      setError("Sign in to vote.");
      return;
    }
    if (banned) return;
    const postRef = doc(db, "gammas", gammaId, "forums", forumId, "posts", postId);
    const voteRef = doc(postRef, "votes", current.uid);
    try {
      if (vote === dir) {
        await deleteDoc(voteRef);
        await updateDoc(postRef, {
          [dir === "up" ? "upvoteCount" : "downvoteCount"]: increment(-1),
        });
        return;
      }
      const updates =
        vote === "up"
          ? { upvoteCount: increment(-1), downvoteCount: increment(1) }
          : vote === "down"
            ? { upvoteCount: increment(1), downvoteCount: increment(-1) }
            : dir === "up"
              ? { upvoteCount: increment(1) }
              : { downvoteCount: increment(1) };
      await setDoc(voteRef, { dir, uid: current.uid });
      await updateDoc(postRef, updates);
    } catch (voteError) {
      console.error(voteError);
      setError("Could not save that vote.");
    }
  };

  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    const current = auth.currentUser;
    if (!current || !gammaId || !forumId || !postId) {
      setError("Sign in to comment.");
      return;
    }
    if (!commentText.trim()) return;
    if (banned) return;
    if (Object.keys(people).length >= LARGE_PUBLIC_ROOM && rejectEditLink(commentText, t("board.publicEditWarning"))) {
      return;
    }
    const postRef = doc(db, "gammas", gammaId, "forums", forumId, "posts", postId);
    try {
      const profile = await getUserDocument(current.uid);
      const nickname = profile?.data()?.nickname || "user";
      await joinGamma(gammaId, current.uid, nickname).catch(() => undefined);
      await addDoc(collection(postRef, "comments"), {
        text: commentText.trim(),
        authorUID: current.uid,
        authorNickname: nickname,
        timestamp: new Date().toISOString(),
      });
      await updateDoc(postRef, { commentCount: increment(1) });
      await recordUserComment(current.uid).catch((error) => console.error(error));
      setCommentText("");
    } catch (commentError) {
      console.error(commentError);
      setError(commentError instanceof Error ? commentError.message : "Could not post that comment.");
    }
  };

  const toggleNotice = async () => {
    if (!article || !gammaId || !forumId || !postId || !staff) return;
    await updateDoc(doc(db, "gammas", gammaId, "forums", forumId, "posts", postId), {
      notice: !article.notice,
    });
  };

  if (error && !article) {
    return (
      <>
        <SideMenu />
        <Page>{error}</Page>
      </>
    );
  }

  if (!article) {
    return (
      <>
        <SideMenu />
        <Page>Loading...</Page>
      </>
    );
  }

  const score = article.upvoteCount - article.downvoteCount;

  return (
    <>
      <SideMenu />
      <Page>
        <Back to={`/gammas/${gammaId}/forums/${forumId}`}>← {gammaName} / {forumName}</Back>
        <ArticleCard>
          <Headline>{article.title}</Headline>
          <Meta>
            <NameWithRole uid={article.authorUID} name={article.authorNickname} people={people} />
            <span>·</span>
            <span>{article.timestamp ? new Date(article.timestamp).toLocaleString() : ""}</span>
            <span>·</span>
            <span>
              Views <SciCount value={article.views} />
            </span>
            <span>·</span>
            <span>
              Comments <SciCount value={article.commentCount} />
            </span>
            {staff && (
              <Ghost type="button" onClick={toggleNotice}>
                {article.notice ? "Unpin notice" : "Pin as notice"}
              </Ghost>
            )}
          </Meta>
          <Body>
            <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}>
              {article.content || ""}
            </ReactMarkdown>
          </Body>
          <AttachmentList attachments={article.attachments} />
          <Votes>
            <VoteButton type="button" $active={vote === "up"} onClick={() => castVote("up")}>
              ▲ Upvote
              <div>
                <SciCount value={article.upvoteCount} />
              </div>
            </VoteButton>
            <Score>
              <SciCount value={score} />
            </Score>
            <VoteButton
              type="button"
              $down
              $active={vote === "down"}
              onClick={() => castVote("down")}
            >
              ▼ Downvote
              <div>
                <SciCount value={article.downvoteCount} />
              </div>
            </VoteButton>
          </Votes>
        </ArticleCard>

        <CommentsHead>
          Comments <SciCount value={comments.length} />
        </CommentsHead>
        {banned && <p style={{ color: "#ff8a8a" }}>You are banned from this Gamma.</p>}
        {error && <p style={{ color: "#ff8a8a" }}>{error}</p>}
        {comments.map((comment) => (
          <CommentCard key={comment.id}>
            <Meta>
              <NameWithRole uid={comment.authorUID} name={comment.authorNickname} people={people} />
              <span>·</span>
              <span>{comment.timestamp ? new Date(comment.timestamp).toLocaleString() : ""}</span>
            </Meta>
            <ChatMessageBody content={comment.text} />
            <AttachmentList attachments={comment.attachments} />
          </CommentCard>
        ))}
        {!banned && (
          <Form onSubmit={addComment}>
            <TextArea
              value={commentText}
              onPaste={(event) => {
                if (Object.keys(people).length < LARGE_PUBLIC_ROOM) return;
                rejectEditLinkPaste(event, t("board.publicEditWarning"));
              }}
              onChange={(event) => setCommentText(event.target.value)}
              placeholder="Write a comment"
            />
            <AttachProblemWidget
              onAttach={(problem) => setCommentText((current) => appendProblemLink(current, problem))}
            />
            <Button type="submit">Reply</Button>
          </Form>
        )}
      </Page>
    </>
  );
}
