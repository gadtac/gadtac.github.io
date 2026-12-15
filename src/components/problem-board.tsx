import { useEffect, useRef, useState } from "react";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { Link, useParams } from "react-router-dom";
import styled from "styled-components";
import SideMenu from "./sidemenu";
import { auth, db } from "../firebase";
import { getUserDocument } from "../user-document";
import { useLanguage } from "../language";
import { DIFFICULTY_VOTES, communityDifficultyFromVotes, isDifficultyVote } from "../game/difficulty";
import GadtacMarkdown from "./gadtac-markdown";
import MarkdownToolbar, { type MarkdownPatcher } from "./markdown-toolbar";
import { EquationBlockButton } from "./equation-blocks";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";
import { readAutoPairEnabled } from "../game/editor-autopair";
import { rejectEditLink, rejectEditLinkPaste } from "../game/edit-link-guard";
import { saveUtterance } from "../game/saved-utterances";

export const SubtaskBadge = styled.span`
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  background: #f5c518;
  color: #1a1400;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.6;
  vertical-align: middle;
`;

const BoardButton = styled.button`
  width: fit-content;
  align-self: center;
  margin: 0;
  padding: 8px 14px;
  border: 0;
  border-radius: 999px;
  background: #243044;
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
`;

const BoardLink = styled(Link)`
  width: fit-content;
  align-self: center;
  margin: 0;
  padding: 8px 14px;
  border-radius: 999px;
  background: #243044;
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
  text-decoration: none;
`;

const BackLink = styled(Link)`
  color: #9ecbff;
  font-weight: 700;
  text-decoration: none;
`;

const Shell = styled.main`
  width: min(1080px, calc(100% - 40px));
  margin: 92px auto 48px;
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - 140px);
  border-radius: 14px;
  background: #12161c;
  color: #e8edf2;
  border: 1px solid #303943;
  overflow: hidden;
`;

const Head = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid #2c3642;
`;

const Notice = styled.p`
  margin: 0;
  padding: 10px 18px;
  background: #2a2412;
  color: #f3e2a4;
  line-height: 1.5;
  font-size: 13px;
`;

const Body = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px 18px 18px;
`;

const Table = styled.div`
  display: grid;
`;

const RowButton = styled.button`
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) 140px 72px;
  gap: 10px;
  align-items: center;
  width: 100%;
  padding: 12px 8px;
  border: 0;
  border-bottom: 1px solid #2c3642;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #1b222b;
  }

  @media (max-width: 720px) {
    grid-template-columns: 56px minmax(0, 1fr);
  }
`;

const Title = styled.span`
  font-weight: 750;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Muted = styled.span`
  color: #9aa6b2;
  font-size: 13px;
`;

const Score = styled.span`
  font-weight: 800;
  color: #f3e2a4;
`;

const ToolRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 8px 0;
`;

const TitleInput = styled.input`
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #3a4654;
  background: #0f1318;
  color: #fff;
  font: inherit;
  font-size: 18px;
`;

const Split = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  min-height: 420px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Writer = styled.textarea`
  width: 100%;
  min-height: 420px;
  box-sizing: border-box;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #3a4654;
  background: #0f1318;
  color: #fff;
  font: inherit;
  line-height: 1.6;
  resize: vertical;
`;

const Preview = styled.div`
  min-height: 420px;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #2c3642;
  background: #0c1015;
  overflow: auto;
`;

const Post = styled.article`
  padding: 10px 0;
  border-top: 1px solid #2c3642;
`;

const CommentBox = styled.textarea`
  width: 100%;
  min-height: 72px;
  box-sizing: border-box;
  margin-top: 8px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid #3a4654;
  background: #0f1318;
  color: #fff;
  font: inherit;
`;

type BoardPost = {
  id: string;
  authorName: string;
  title: string;
  text: string;
  upvotes: string[];
  downvotes: string[];
  commentCount: number;
};

type BoardComment = { id: string; authorName: string; text: string };
type Draft = { id: string; title: string; body: string; savedAt: number };
type OwnedProject = { id: string; title: string; collectionName: "notebooks" | "localProblems" };

function draftKey(uid: string) {
  return `gadtac-board-drafts:${uid}`;
}

function readDrafts(uid: string): Draft[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(draftKey(uid)) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDrafts(uid: string, drafts: Draft[]) {
  localStorage.setItem(draftKey(uid), JSON.stringify(drafts.slice(0, 40)));
}

function postTitle(data: { title?: unknown; text?: unknown }) {
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (title) return title;
  const text = typeof data.text === "string" ? data.text.trim() : "";
  return text.split("\n")[0]?.slice(0, 80) || "—";
}

function resourceFromLink(raw: string) {
  try {
    const url = new URL(raw, window.location.origin);
    const notes = url.pathname.match(/^\/notes\/([^/]+)/);
    if (notes) return { collectionName: "notebooks" as const, id: decodeURIComponent(notes[1]) };
    const local = url.pathname.match(/^\/view-local-problem\/([^/]+)/);
    if (local) return { collectionName: "localProblems" as const, id: decodeURIComponent(local[1]) };
    const queryLocal = url.searchParams.get("localProblem");
    if (url.pathname === "/notes" && queryLocal) {
      return { collectionName: "localProblems" as const, id: queryLocal };
    }
    return null;
  } catch {
    return null;
  }
}

async function documentBody(collectionName: "notebooks" | "localProblems", id: string) {
  const snap = await getDoc(doc(db, collectionName, id));
  if (!snap.exists()) return "";
  const data = snap.data();
  const pages = Array.isArray(data.pages)
    ? data.pages.filter((page): page is string => typeof page === "string")
    : [];
  if (pages.length > 0) return pages.join("\n\n---\n\n");
  if (typeof data.context === "string") return data.context;
  if (typeof data.statement === "string") return data.statement;
  return "";
}

export function ProblemBoardLink({ to }: { to: string }) {
  const { t } = useLanguage();
  return <BoardLink to={to}>{t("problems.board")}</BoardLink>;
}

export function ProblemBoard({
  collectionName,
  problemId,
  backTo,
}: {
  collectionName: "problems" | "localProblems";
  problemId: string;
  backTo: string;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"list" | "post" | "write">("list");
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [comments, setComments] = useState<BoardComment[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("");
  const [autoPair, setAutoPair] = useState(readAutoPairEnabled);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [projects, setProjects] = useState<OwnedProject[]>([]);
  const [picker, setPicker] = useState<"draft" | "project" | null>(null);
  const [linkValue, setLinkValue] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const selected = posts.find((post) => post.id === selectedId) || null;
  const uid = auth.currentUser?.uid || "";

  useEffect(() => {
    if (!problemId) return;
    const postsQuery = query(collection(db, collectionName, problemId, "board"), orderBy("createdAt", "desc"));
    return onSnapshot(postsQuery, (snapshot) => {
      setPosts(
        snapshot.docs.map((entry) => {
          const data = entry.data();
          return {
            id: entry.id,
            authorName: String(data.authorName || "GADTAC"),
            title: postTitle(data),
            text: String(data.text || ""),
            upvotes: Array.isArray(data.upvotes) ? data.upvotes.map(String) : [],
            downvotes: Array.isArray(data.downvotes) ? data.downvotes.map(String) : [],
            commentCount: typeof data.commentCount === "number" ? data.commentCount : 0,
          };
        })
      );
    }, () => setPosts([]));
  }, [collectionName, problemId]);

  useEffect(() => {
    if (mode !== "post" || !selectedId) return;
    const commentsQuery = query(
      collection(db, collectionName, problemId, "board", selectedId, "comments"),
      orderBy("createdAt", "asc")
    );
    return onSnapshot(commentsQuery, (snapshot) => {
      setComments(
        snapshot.docs.map((entry) => ({
          id: entry.id,
          authorName: String(entry.data().authorName || "GADTAC"),
          text: String(entry.data().text || ""),
        }))
      );
    }, () => setComments([]));
  }, [mode, collectionName, problemId, selectedId]);

  const applyPatch = (patcher: MarkdownPatcher) => {
    const textarea = areaRef.current;
    const source = textarea?.value ?? body;
    const start = textarea?.selectionStart ?? source.length;
    const end = textarea?.selectionEnd ?? source.length;
    const patch = patcher(source, start, end);
    setBody(patch.text);
    window.setTimeout(() => {
      areaRef.current?.focus();
      areaRef.current?.setSelectionRange(patch.start, patch.end);
    }, 0);
  };

  const publish = async () => {
    const user = auth.currentUser;
    const nextTitle = title.trim();
    const nextBody = body.trim();
    if (!user) {
      setStatus(t("problems.boardSignIn"));
      return;
    }
    if (!nextTitle || !nextBody) return;
    if (rejectEditLink(nextBody, t("board.publicEditWarning"))) return;
    const profile = await getUserDocument(user.uid);
    const authorName = String(profile?.data()?.nickname || "").trim() || "GADTAC";
    await addDoc(collection(db, collectionName, problemId, "board"), {
      authorId: user.uid,
      authorName,
      title: nextTitle.slice(0, 120),
      text: nextBody.slice(0, 20000),
      upvotes: [],
      downvotes: [],
      commentCount: 0,
      createdAt: serverTimestamp(),
    });
    setTitle("");
    setBody("");
    setMode("list");
    setStatus("");
  };

  const vote = async (post: BoardPost, direction: "up" | "down") => {
    const user = auth.currentUser;
    if (!user) return;
    const ref = doc(db, collectionName, problemId, "board", post.id);
    const up = post.upvotes.includes(user.uid);
    const down = post.downvotes.includes(user.uid);
    if (direction === "up") {
      await updateDoc(ref, {
        upvotes: up ? arrayRemove(user.uid) : arrayUnion(user.uid),
        downvotes: arrayRemove(user.uid),
      });
    } else {
      await updateDoc(ref, {
        downvotes: down ? arrayRemove(user.uid) : arrayUnion(user.uid),
        upvotes: arrayRemove(user.uid),
      });
    }
  };

  const sendComment = async () => {
    const user = auth.currentUser;
    const text = comment.trim();
    if (!user || !selected || !text) return;
    if (rejectEditLink(text, t("board.publicEditWarning"))) return;
    const profile = await getUserDocument(user.uid);
    const authorName = String(profile?.data()?.nickname || "").trim() || "GADTAC";
    await addDoc(collection(db, collectionName, problemId, "board", selected.id, "comments"), {
      authorId: user.uid,
      authorName,
      text: text.slice(0, 4000),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, collectionName, problemId, "board", selected.id), {
      commentCount: increment(1),
    });
    setComment("");
  };

  const saveDraft = () => {
    const user = auth.currentUser;
    if (!user) return;
    const next: Draft = {
      id: `${Date.now()}`,
      title: title.trim() || t("board.write"),
      body,
      savedAt: Date.now(),
    };
    const stored = [next, ...readDrafts(user.uid).filter((item) => item.body !== body || item.title !== next.title)];
    writeDrafts(user.uid, stored);
    setDrafts(stored);
    setStatus(t("board.draftSaved"));
  };

  const loadOwnedProjects = async () => {
    const user = auth.currentUser;
    if (!user) return;
    const [notebooks, problems] = await Promise.all([
      getDocs(query(collection(db, "notebooks"), where("ownerId", "==", user.uid))),
      getDocs(query(collection(db, "localProblems"), where("ownerId", "==", user.uid))),
    ]);
    const owned: OwnedProject[] = [
      ...notebooks.docs.map((entry) => ({
        id: entry.id,
        title: String(entry.data().title || entry.id),
        collectionName: "notebooks" as const,
      })),
      ...problems.docs.map((entry) => ({
        id: entry.id,
        title: String(entry.data().title || entry.id),
        collectionName: "localProblems" as const,
      })),
    ];
    setProjects(owned);
    setPicker("project");
  };

  const loadFromLink = async () => {
    const raw = linkValue.trim();
    if (!raw) return;
    if (rejectEditLink(raw, t("board.publicEditWarning"))) return;
    const target = resourceFromLink(raw);
    if (!target) return;
    const loaded = await documentBody(target.collectionName, target.id);
    if (loaded) setBody(loaded);
  };

  return (
    <>
      <SideMenu />
      <Shell aria-label={t("problems.board")}>
            <Head>
              <strong>{t("problems.board")}</strong>
              <ToolRow>
                {mode !== "list" ? (
                  <BoardButton type="button" onClick={() => setMode("list")}>{t("board.back")}</BoardButton>
                ) : (
                  <BoardButton type="button" onClick={() => { setMode("write"); setSelectedId(null); }}>{t("board.write")}</BoardButton>
                )}
                <BackLink to={backTo}>{t("board.returnProblem")}</BackLink>
              </ToolRow>
            </Head>
            <Notice>{t("problems.boardNotice")}</Notice>
            <Body>
              {mode === "list" && (
                <Table>
                  {posts.length === 0 ? <p>{t("problems.boardEmpty")}</p> : null}
                  {posts.map((post) => (
                    <RowButton key={post.id} type="button" onClick={() => { setSelectedId(post.id); setMode("post"); }}>
                      <Score>{post.upvotes.length - post.downvotes.length}</Score>
                      <Title>{post.title}</Title>
                      <Muted>{post.authorName}</Muted>
                      <Muted>{post.commentCount}</Muted>
                    </RowButton>
                  ))}
                </Table>
              )}
              {mode === "post" && selected && (
                <div>
                  <h2 style={{ marginTop: 0 }}>{selected.title}</h2>
                  <Muted>{selected.authorName}</Muted>
                  <ToolRow>
                    <BoardButton type="button" onClick={() => void vote(selected, "up")}>▲ {selected.upvotes.length}</BoardButton>
                    <BoardButton type="button" onClick={() => void vote(selected, "down")}>▼ {selected.downvotes.length}</BoardButton>
                    <BoardButton type="button" onClick={() => {
                      const quoted = selected.text.split("\n").map((line) => `> ${line}`).join("\n");
                      setTitle(selected.title.startsWith("Re:") ? selected.title : `Re: ${selected.title}`);
                      setBody(`${quoted}\n\n`);
                      setMode("write");
                    }}>{t("board.quote")}</BoardButton>
                    <BoardButton type="button" onClick={() => {
                      const user = auth.currentUser;
                      if (!user) return;
                      void saveUtterance(user.uid, {
                        source: "board",
                        sourceId: selected.id,
                        sourceTitle: selected.title,
                        author: selected.authorName,
                        content: selected.text,
                      }).then(() => setStatus(t("board.draftSaved")));
                    }}>{t("board.saveSpeech")}</BoardButton>
                  </ToolRow>
                  <Preview>
                    <GadtacMarkdown>{selected.text}</GadtacMarkdown>
                  </Preview>
                  {comments.map((entry) => (
                    <Post key={entry.id}>
                      <strong>{entry.authorName}</strong>
                      <GadtacMarkdown>{entry.text}</GadtacMarkdown>
                    </Post>
                  ))}
                  <CommentBox
                    value={comment}
                    maxLength={4000}
                    placeholder={t("board.reply")}
                    onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
                    onChange={(event) => setComment(event.target.value)}
                  />
                  <ToolRow>
                    <AttachProblemWidget onAttach={(problem) => setComment((current) => appendProblemLink(current, problem))} />
                    <BoardButton type="button" onClick={() => void sendComment()}>{t("board.reply")}</BoardButton>
                  </ToolRow>
                </div>
              )}
              {mode === "write" && (
                <div>
                  <TitleInput value={title} maxLength={120} placeholder={t("board.write")} onChange={(event) => setTitle(event.target.value)} />
                  <ToolRow>
                    <MarkdownToolbar disabled={false} autoPair={autoPair} onAutoPairChange={setAutoPair} onApply={applyPatch} />
                    <EquationBlockButton onApply={applyPatch} />
                    <AttachProblemWidget onAttach={(problem) => setBody((current) => appendProblemLink(current, problem))} />
                  </ToolRow>
                  <Split>
                    <Writer
                      ref={areaRef}
                      value={body}
                      onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
                      onChange={(event) => setBody(event.target.value)}
                    />
                    <Preview>
                      <GadtacMarkdown>{body}</GadtacMarkdown>
                    </Preview>
                  </Split>
                  <Muted>{t("board.drafts")}</Muted>
                  <ToolRow>
                    <BoardButton type="button" onClick={saveDraft}>{t("board.saveDraft")}</BoardButton>
                    <BoardButton type="button" onClick={() => { setDrafts(readDrafts(uid)); setPicker("draft"); }}>{t("board.loadDraft")}</BoardButton>
                    <BoardButton type="button" onClick={() => void loadOwnedProjects()}>{t("board.loadProject")}</BoardButton>
                    <TitleInput style={{ maxWidth: 280, fontSize: 14 }} value={linkValue} placeholder="https://" onChange={(event) => setLinkValue(event.target.value)} />
                    <BoardButton type="button" onClick={() => void loadFromLink()}>{t("board.loadLink")}</BoardButton>
                    <BoardButton type="button" onClick={() => void publish()}>{t("problems.boardPost")}</BoardButton>
                  </ToolRow>
                  {picker === "draft" && (
                    <div>
                      {drafts.length === 0 ? <p>{t("board.noDrafts")}</p> : drafts.map((draft) => (
                        <RowButton key={draft.id} type="button" onClick={() => { setTitle(draft.title); setBody(draft.body); setPicker(null); }}>
                          <Score />
                          <Title>{draft.title}</Title>
                          <Muted />
                          <Muted />
                        </RowButton>
                      ))}
                    </div>
                  )}
                  {picker === "project" && projects.map((project) => (
                    <RowButton key={`${project.collectionName}-${project.id}`} type="button" onClick={() => {
                      void documentBody(project.collectionName, project.id).then((loaded) => {
                        if (loaded) setBody(loaded);
                        if (!title.trim()) setTitle(project.title);
                        setPicker(null);
                      });
                    }}>
                      <Score />
                      <Title>{project.title}</Title>
                      <Muted>{project.collectionName}</Muted>
                      <Muted />
                    </RowButton>
                  ))}
                  {status ? <p>{status}</p> : null}
                </div>
              )}
            </Body>
      </Shell>
    </>
  );
}

export function OfficialProblemBoardPage() {
  const { number } = useParams();
  const { t } = useLanguage();
  const [problemId, setProblemId] = useState<string | null>(null);

  useEffect(() => {
    const parsed = Number(number);
    if (!Number.isInteger(parsed)) return;
    void getDocs(query(collection(db, "problems"), where("number", "==", parsed))).then((snapshot) => {
      setProblemId(snapshot.docs[0]?.id || "");
    });
  }, [number]);

  if (!problemId) {
    return (
      <>
        <SideMenu />
        <Shell><Body>{problemId === "" ? t("problems.notFound") : t("common.loading")}</Body></Shell>
      </>
    );
  }
  return <ProblemBoard collectionName="problems" problemId={problemId} backTo={`/problems/${number}`} />;
}

export function LocalProblemBoardPage() {
  const { problemID = "" } = useParams();
  return (
    <ProblemBoard
      collectionName="localProblems"
      problemId={problemID}
      backTo={`/view-local-problem/${encodeURIComponent(problemID)}`}
    />
  );
}

export function ProblemHints({
  hints,
  solved,
  storageKey,
}: {
  hints: string[];
  solved: boolean;
  storageKey?: string;
}) {
  const { t } = useLanguage();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [unlocked, setUnlocked] = useState<number[]>(() => {
    if (solved) return hints.map((_, index) => index);
    if (!storageKey) return [];
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return Array.isArray(stored) ? stored.filter((value) => Number.isInteger(value)) : [];
    } catch {
      return [];
    }
  });
  if (hints.length === 0) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <BoardButton type="button" onClick={() => setOpenIndex(openIndex === null ? -1 : null)}>
        {t("problems.hints")}
      </BoardButton>
      {openIndex !== null &&
        hints.map((hint, index) => {
          const visible = solved || unlocked.includes(index);
          return (
            <Post key={index}>
              <button
                type="button"
                onClick={() => {
                  if (visible) {
                    setOpenIndex(index);
                    return;
                  }
                  if (index > 0 && !unlocked.includes(index - 1) && !solved) return;
                  setUnlocked((current) => {
                    const next = current.includes(index) ? current : [...current, index];
                    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
                    return next;
                  });
                  setOpenIndex(index);
                }}
              >
                {t("localProblem.hintNumber", { number: index + 1 })}
              </button>
              {visible && openIndex === index ? <p>{hint}</p> : null}
            </Post>
          );
        })}
    </div>
  );
}

export function SolverDifficultyVote({
  collectionName,
  problemId,
  enabled,
  solved,
}: {
  collectionName: "localProblems";
  problemId: string;
  enabled: boolean;
  solved: boolean;
}) {
  const { t } = useLanguage();
  const [vote, setVote] = useState("");
  const [message, setMessage] = useState("");
  if (!enabled) return null;
  return (
    <div style={{ marginTop: 16 }}>
      <strong>{t("localProblem.acceptDifficulty")}</strong>
      <p>{t("localProblem.difficultyVoteHint")}</p>
      <select value={vote} onChange={(event) => setVote(event.target.value)} disabled={!solved}>
        <option value="">{t("localProblem.pickDifficulty")}</option>
        {DIFFICULTY_VOTES.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
      <BoardButton
        type="button"
        disabled={!solved || !vote}
        onClick={() => {
          void (async () => {
            const user = auth.currentUser;
            if (!user || !vote || !isDifficultyVote(vote)) return;
            const profile = await getUserDocument(user.uid);
            const nickname = String(profile?.data()?.nickname || "").trim();
            if (!nickname) {
              setMessage(t("localProblem.needNickname"));
              return;
            }
            await setDoc(doc(db, collectionName, problemId, "difficultyVotes", user.uid), {
              uid: user.uid,
              nickname,
              vote,
              comment: "",
              votedAt: new Date().toISOString(),
            });
            const snapshot = await getDocs(collection(db, collectionName, problemId, "difficultyVotes"));
            const votes = snapshot.docs.map((entry) => String(entry.data().vote || ""));
            const community = communityDifficultyFromVotes(votes);
            if (community) {
              await updateDoc(doc(db, collectionName, problemId), {
                communityDifficulty: community,
                difficultyVoteCount: votes.length,
              });
            }
            setMessage(t("localProblem.difficultySaved"));
          })();
        }}
      >
        {t("localProblem.saveDifficulty")}
      </BoardButton>
      {message ? <p>{message}</p> : null}
    </div>
  );
}
