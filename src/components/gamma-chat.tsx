import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import { isBanned, type GammaPerson } from "../game/gammas";
import { NameWithRole } from "./gamma-roles";
import { joinGamma, loadPeople } from "../game/gamma-people";
import { parseAttachments } from "../game/attachments";
import { AttachmentList } from "./attachments";
import { SciCount } from "./sci-count";
import { ChatMessageBody } from "./chat-message-body";
import { usePageTitle } from "../page-title";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";
import { markDocumentsRead, parseReadBy, readerCount } from "../game/read-receipts";
import { MessageReadCount, ReadReceiptPrompt, useReadReceiptPreference } from "./read-receipt-prompt";

type Post = {
  id: string;
  context: string;
  authorUID: string;
  authorNickname: string;
  timestamp: string;
  attachments: ReturnType<typeof parseAttachments>;
  readBy: string[];
};

const Page = styled.main`
  width: min(720px, calc(100% - 48px));
  margin: 84px auto 48px;
  color: white;
`;

const Back = styled(Link)`
  color: #1d9bf0;
  text-decoration: none;
`;

const Title = styled.h1`
  margin: 12px 0 8px;
`;

const Lead = styled.p`
  color: #9aa4af;
  margin: 0 0 16px;
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
  margin-bottom: 20px;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 120px;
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

const Card = styled.article`
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  padding: 14px 16px;
  margin-bottom: 12px;
  position: relative;
`;

const Meta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: #8b8b8b;
  font-size: 13px;
  line-height: 18px;
  margin-bottom: 8px;
`;

const Body = styled.div`
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.5;
`;

const Row = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`;

const Ghost = styled.button`
  border: 0;
  background: #222;
  color: #ddd;
  border-radius: 999px;
  padding: 6px 10px;
  cursor: pointer;
`;

const Comment = styled.div`
  margin-top: 8px;
  padding: 10px 12px;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 12px;
`;

export default function GammaChat() {
  const { gammaId, chatId } = useParams<{ gammaId: string; chatId: string }>();
  const navigate = useNavigate();
  const user = auth.currentUser;
  const [gammaName, setGammaName] = useState("Gamma");
  const [chatName, setChatName] = useState("Chat");
  usePageTitle(chatName === "Chat" ? null : chatName);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likes, setLikes] = useState<Record<string, Set<string>>>({});
  const [comments, setComments] = useState<
    Record<
      string,
      {
        id: string;
        text: string;
        authorNickname: string;
        authorUID: string;
        attachments: ReturnType<typeof parseAttachments>;
      }[]
    >
  >({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [commentText, setCommentText] = useState("");
  const [people, setPeople] = useState<Record<string, GammaPerson>>({});
  const markedRead = useRef(new Set<string>());
  const { promptOpen, enabled: showReadCounts, choose: chooseReadReceipts } = useReadReceiptPreference();

  useEffect(() => {
    if (!gammaId || !chatId) return;

    getDoc(doc(db, "gammas", gammaId)).then((snapshot) => {
      if (snapshot.exists()) setGammaName(snapshot.data().name || "Gamma");
    });
    getDoc(doc(db, "gammas", gammaId, "chats", chatId)).then((snapshot) => {
      if (snapshot.exists()) setChatName(snapshot.data().name || "Chat");
    });
    loadPeople(gammaId).then(setPeople).catch((error) => console.error(error));

    const unsubscribe = onSnapshot(
      query(
        collection(db, "gammas", gammaId, "chats", chatId, "posts"),
        orderBy("timestamp", "desc")
      ),
      async (snapshot) => {
        setPosts(
          snapshot.docs.map((entry) => ({
            id: entry.id,
            context: entry.data().context || "",
            authorUID: entry.data().authorUID || "",
            authorNickname: entry.data().authorNickname || "user",
            timestamp: entry.data().timestamp || "",
            attachments: parseAttachments(entry.data().attachments),
            readBy: parseReadBy(entry.data().readBy),
          }))
        );
        const nextLikes: Record<string, Set<string>> = {};
        await Promise.all(
          snapshot.docs.map(async (entry) => {
            const likeSnap = await getDocs(collection(entry.ref, "likes"));
            nextLikes[entry.id] = new Set(likeSnap.docs.map((like) => like.id));
          })
        );
        setLikes(nextLikes);
      }
    );

    return () => unsubscribe();
  }, [gammaId, chatId]);

  useEffect(() => {
    if (!showReadCounts || !user?.uid || !gammaId || !chatId) return;
    const pending = posts.filter(
      (post) =>
        post.authorUID !== user.uid &&
        !(post.readBy ?? []).includes(user.uid) &&
        !markedRead.current.has(post.id)
    );
    if (pending.length === 0) return;
    pending.forEach((post) => markedRead.current.add(post.id));
    setPosts((current) =>
      current.map((post) =>
        pending.some((item) => item.id === post.id)
          ? { ...post, readBy: [...(post.readBy ?? []), user.uid] }
          : post
      )
    );
    void markDocumentsRead(
      pending.map((post) => doc(db, "gammas", gammaId, "chats", chatId, "posts", post.id)),
      user.uid
    );
  }, [chatId, gammaId, posts, showReadCounts, user?.uid]);

  useEffect(() => {
    if (!gammaId || !chatId || !openId) return;
    const unsubscribe = onSnapshot(
      query(
        collection(db, "gammas", gammaId, "chats", chatId, "posts", openId, "comments"),
        orderBy("timestamp", "asc")
      ),
      (snapshot) => {
        setComments((current) => ({
          ...current,
          [openId]: snapshot.docs.map((entry) => ({
            id: entry.id,
            text: entry.data().text || "",
            authorNickname: entry.data().authorNickname || "user",
            authorUID: entry.data().authorUID || "",
            attachments: parseAttachments(entry.data().attachments),
          })),
        }));
      }
    );
    return () => unsubscribe();
  }, [gammaId, chatId, openId]);

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !gammaId || !chatId) {
      navigate("/login");
      return;
    }
    if (!draft.trim()) return;
    if (isBanned(people, user.uid)) return;
    const profile = await getUserDocument(user.uid);
    await joinGamma(gammaId, user.uid, profile?.data()?.nickname || "user").catch(() => undefined);
    await addDoc(collection(db, "gammas", gammaId, "chats", chatId, "posts"), {
      context: draft.trim(),
      authorUID: user.uid,
      authorNickname: profile?.data()?.nickname || "user",
      timestamp: new Date().toISOString(),
      readBy: [user.uid],
    });
    setDraft("");
  };

  const toggleLike = async (postId: string) => {
    if (!user || !gammaId || !chatId) return;
    const likeRef = doc(db, "gammas", gammaId, "chats", chatId, "posts", postId, "likes", user.uid);
    if (likes[postId]?.has(user.uid)) {
      await deleteDoc(likeRef);
      setLikes((current) => {
        const next = new Set(current[postId] || []);
        next.delete(user.uid);
        return { ...current, [postId]: next };
      });
    } else {
      await setDoc(likeRef, { userId: user.uid });
      setLikes((current) => {
        const next = new Set(current[postId] || []);
        next.add(user.uid);
        return { ...current, [postId]: next };
      });
    }
  };

  const addComment = async (event: FormEvent, postId: string) => {
    event.preventDefault();
    if (!user || !gammaId || !chatId || !commentText.trim()) return;
    if (isBanned(people, user.uid)) return;
    const profile = await getUserDocument(user.uid);
    await joinGamma(gammaId, user.uid, profile?.data()?.nickname || "user").catch(() => undefined);
    await addDoc(
      collection(db, "gammas", gammaId, "chats", chatId, "posts", postId, "comments"),
      {
        text: commentText.trim(),
        authorUID: user.uid,
        authorNickname: profile?.data()?.nickname || "user",
        timestamp: new Date().toISOString(),
      }
    );
    setCommentText("");
  };

  return (
    <>
      <ReadReceiptPrompt open={promptOpen} onChoose={chooseReadReceipts} />
      <SideMenu />
      <Page>
        <Back to={`/gammas/${gammaId}`}>← {gammaName}</Back>
        <Title>{chatName}</Title>
        {isBanned(people, user?.uid) && (
          <p style={{ color: "#ff8a8a" }}>You are banned from this Gamma.</p>
        )}
        <Form onSubmit={publish}>
          <TextArea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="What is happening?!"
          />
          <AttachProblemWidget onAttach={(problem) => setDraft((current) => appendProblemLink(current, problem))} />
          <Button type="submit">Post</Button>
        </Form>
        {posts.map((post) => (
          <Card key={post.id}>
            <Meta>
              <NameWithRole uid={post.authorUID} name={post.authorNickname} people={people} />
              <span>·</span>
              {post.timestamp ? new Date(post.timestamp).toLocaleString() : ""}
              <MessageReadCount
                show={showReadCounts}
                count={readerCount(post.readBy, post.authorUID)}
                isOwn={user?.uid === post.authorUID}
              />
            </Meta>
            <Body>
              <ChatMessageBody content={post.context} />
              <AttachmentList attachments={post.attachments} />
            </Body>
            <Row>
              <Ghost type="button" onClick={() => toggleLike(post.id)}>
                {likes[post.id]?.has(user?.uid ?? "") ? "❤️" : "♡"}{" "}
                <SciCount value={likes[post.id]?.size || 0} />
              </Ghost>
              <Ghost
                type="button"
                onClick={() => setOpenId((current) => (current === post.id ? null : post.id))}
              >
                💬 <SciCount value={comments[post.id]?.length || 0} />
              </Ghost>
            </Row>
            {openId === post.id && (
              <>
                {(comments[post.id] || []).map((comment) => (
                  <Comment key={comment.id}>
                    <Meta>
                      <NameWithRole uid={comment.authorUID} name={comment.authorNickname} people={people} />
                    </Meta>
                    <ChatMessageBody content={comment.text} />
                    <AttachmentList attachments={comment.attachments} />
                  </Comment>
                ))}
                <Form onSubmit={(event) => addComment(event, post.id)}>
                  <TextArea
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    placeholder="Write a comment"
                    style={{ minHeight: 76 }}
                  />
                  <AttachProblemWidget
                    onAttach={(problem) => setCommentText((current) => appendProblemLink(current, problem))}
                  />
                  <Button type="submit">Reply</Button>
                </Form>
              </>
            )}
          </Card>
        ))}
      </Page>
    </>
  );
}
