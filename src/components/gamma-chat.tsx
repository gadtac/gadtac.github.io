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
import { recordUserComment } from "../game/user-progress";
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
import { useLanguage } from "../language";
import { saveUtterance } from "../game/saved-utterances";
import { LARGE_PUBLIC_ROOM, rejectEditLink, rejectEditLinkPaste } from "../game/edit-link-guard";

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
  display: flex;
  width: min(900px, calc(100% - 48px));
  height: calc(100vh - 100px);
  min-height: 420px;
  flex-direction: column;
  margin: 78px auto 22px;
  overflow: hidden;
  border: 1px solid #293b4c;
  border-radius: 18px;
  background: #111a23;
  color: white;

  @media (max-width: 700px) {
    width: calc(100% - 72px);
    margin-right: 64px;
  }
`;

const Back = styled(Link)`
  color: #7bc5ff;
  text-decoration: none;
  font-size: 13px;
  font-weight: 700;
`;

const ChatHeader = styled.header`
  flex: 0 0 auto;
  padding: 18px 22px 14px;
  border-bottom: 1px solid #293b4c;
  background: linear-gradient(135deg, #1d2c3a, #17232f);
`;

const Title = styled.h1`
  margin: 8px 0 4px;
  font-size: 21px;
`;

const Lead = styled.p`
  color: #9aaaba;
  margin: 0;
  font-size: 12px;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 64px;
  max-height: 140px;
  padding: 10px 12px;
  border: 1px solid #394d60;
  border-radius: 14px;
  background: #101923;
  color: white;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;

const Button = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 9px 18px;
  background: #1d9bf0;
  color: white;
  font-weight: 700;
  cursor: pointer;
  justify-self: end;
`;

const MessageFeed = styled.div`
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  padding: 18px 20px;
  scroll-behavior: smooth;
`;

const EmptyChat = styled.p`
  margin: auto;
  padding: 20px;
  color: #9aaaba;
  text-align: center;
  font-size: 14px;
`;

const Meta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 7px;
  color: #b7c5d2;
  font-size: 11px;
  line-height: 16px;
`;

const Body = styled.div`
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.55;

  p {
    margin: 0;
  }
`;

const MessageRow = styled.div<{ $own: boolean }>`
  display: flex;
  align-items: flex-end;
  justify-content: ${(props) => (props.$own ? "flex-end" : "flex-start")};
  gap: 8px;
`;

const Bubble = styled.article<{ $own: boolean }>`
  position: relative;
  width: fit-content;
  max-width: min(78%, 680px);
  padding: 10px 13px;
  border: 1px solid ${(props) => (props.$own ? "#286895" : "#334453")};
  border-radius: ${(props) => (props.$own ? "18px 18px 5px 18px" : "18px 18px 18px 5px")};
  background: ${(props) => (props.$own ? "#17486c" : "#202d38")};
  color: #f5f8fb;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.12);

  @media (max-width: 600px) {
    max-width: 90%;
  }
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
`;

const Ghost = styled.button`
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.12);
  color: #e4edf5;
  border-radius: 999px;
  padding: 5px 9px;
  cursor: pointer;
  font-size: 12px;

  &:hover {
    background: rgba(255, 255, 255, 0.12);
  }
`;

const Comment = styled.div`
  margin-top: 8px;
  padding: 9px 10px;
  background: rgba(9, 15, 21, 0.45);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
`;

const ReplyForm = styled.form`
  display: grid;
  gap: 7px;
  margin-top: 9px;
`;

const Composer = styled.form`
  display: grid;
  flex: 0 0 auto;
  gap: 9px;
  padding: 12px 16px 14px;
  border-top: 1px solid #293b4c;
  background: #17232f;
`;

const ComposerRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;

  ${TextArea} {
    min-width: 0;
    flex: 1;
    min-height: 44px;
    max-height: 120px;
    resize: none;
  }
`;

export default function GammaChat() {
  const { t } = useLanguage();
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
  const feedRef = useRef<HTMLDivElement>(null);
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
        orderBy("timestamp", "asc")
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
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [posts.length]);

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
    if (Object.keys(people).length >= LARGE_PUBLIC_ROOM && rejectEditLink(draft, t("board.publicEditWarning"))) {
      return;
    }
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
    if (Object.keys(people).length >= LARGE_PUBLIC_ROOM && rejectEditLink(commentText, t("board.publicEditWarning"))) {
      return;
    }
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
    await recordUserComment(user.uid).catch((error) => console.error(error));
    setCommentText("");
  };

  const saveChatUtterance = async (
    sourceId: string,
    author: string,
    content: string
  ) => {
    if (!user || !gammaId || !chatId) return;
    try {
      await saveUtterance(user.uid, {
        source: "gamma-chat",
        sourceId: `${gammaId}/${chatId}/${sourceId}`,
        sourceTitle: `${gammaName} / ${chatName}`,
        author,
        content,
      });
      alert(t("chat.utteranceSaved"));
    } catch (saveError) {
      console.error("Could not save Gamma chat message:", saveError);
      alert(t("chat.saveUtteranceError"));
    }
  };

  return (
    <>
      <ReadReceiptPrompt open={promptOpen} onChoose={chooseReadReceipts} />
      <SideMenu />
      <Page>
        <ChatHeader>
          <Back to={`/gammas/${gammaId}`}>← {gammaName}</Back>
          <Title>{chatName}</Title>
          <Lead>{gammaName} · {t("gammaChat.messageCount", { count: posts.length })}</Lead>
        </ChatHeader>
        {isBanned(people, user?.uid) && (
          <p style={{ margin: "10px 20px 0", color: "#ff8a8a" }}>
            You are banned from this Gamma.
          </p>
        )}
        <MessageFeed ref={feedRef} aria-label={`${chatName} messages`}>
          {posts.length === 0 && <EmptyChat>{t("gammaChat.empty")}</EmptyChat>}
          {posts.map((post) => {
            const isOwn = user?.uid === post.authorUID;
            return (
              <MessageRow key={post.id} $own={isOwn}>
                <Bubble $own={isOwn}>
                  <Meta>
                    <NameWithRole uid={post.authorUID} name={post.authorNickname} people={people} />
                    <span>·</span>
                    {post.timestamp ? new Date(post.timestamp).toLocaleString() : ""}
                    <MessageReadCount
                      show={showReadCounts}
                      count={readerCount(post.readBy, post.authorUID)}
                      isOwn={isOwn}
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
                    {user && (
                      <Ghost
                        type="button"
                        onClick={() =>
                          void saveChatUtterance(
                            `post/${post.id}`,
                            post.authorNickname,
                            post.context
                          )
                        }
                      >
                        {t("chat.saveUtterance")}
                      </Ghost>
                    )}
                  </Row>
                  {openId === post.id && (
                    <>
                      {(comments[post.id] || []).map((comment) => (
                        <Comment key={comment.id}>
                          <Meta>
                            <NameWithRole
                              uid={comment.authorUID}
                              name={comment.authorNickname}
                              people={people}
                            />
                          </Meta>
                          <ChatMessageBody content={comment.text} />
                          <AttachmentList attachments={comment.attachments} />
                          {user && (
                            <Ghost
                              type="button"
                              onClick={() =>
                                void saveChatUtterance(
                                  `comment/${post.id}/${comment.id}`,
                                  comment.authorNickname,
                                  comment.text
                                )
                              }
                            >
                              {t("chat.saveUtterance")}
                            </Ghost>
                          )}
                        </Comment>
                      ))}
                      <ReplyForm onSubmit={(event) => addComment(event, post.id)}>
                        <TextArea
                          value={commentText}
                          onPaste={(event) => {
                            if (Object.keys(people).length < LARGE_PUBLIC_ROOM) return;
                            rejectEditLinkPaste(event, t("board.publicEditWarning"));
                          }}
                          onChange={(event) => setCommentText(event.target.value)}
                          placeholder={t("gammaChat.replyPlaceholder")}
                          style={{ minHeight: 58 }}
                        />
                        <AttachProblemWidget
                          onAttach={(problem) =>
                            setCommentText((current) => appendProblemLink(current, problem))
                          }
                        />
                        <Button type="submit">{t("gammaChat.reply")}</Button>
                      </ReplyForm>
                    </>
                  )}
                </Bubble>
              </MessageRow>
            );
          })}
        </MessageFeed>
        <Composer onSubmit={publish}>
          <ComposerRow>
            <AttachProblemWidget
              placement="up"
              onAttach={(problem) => setDraft((current) => appendProblemLink(current, problem))}
            />
            <TextArea
              value={draft}
              onPaste={(event) => {
                if (Object.keys(people).length < LARGE_PUBLIC_ROOM) return;
                rejectEditLinkPaste(event, t("board.publicEditWarning"));
              }}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing &&
                  !isBanned(people, user?.uid)
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={t("gammaChat.messagePlaceholder", { chat: chatName })}
              disabled={isBanned(people, user?.uid)}
              aria-label={`Message ${chatName}`}
            />
            <Button type="submit" disabled={!draft.trim() || isBanned(people, user?.uid)}>
              {t("gammaChat.send")}
            </Button>
          </ComposerRow>
        </Composer>
      </Page>
    </>
  );
}
