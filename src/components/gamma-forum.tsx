import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import {
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import {
  FORUM_RECOMMENDED_MIN_UPVOTES,
  isBanned,
  isOwner,
  isStaff,
  type GammaPerson,
} from "../game/gammas";
import { NameWithRole } from "./gamma-roles";
import { joinGamma, loadPeople } from "../game/gamma-people";
import { SciCount } from "./sci-count";
import { articleFromData, type ForumArticle } from "../game/gamma-articles";
import { usePageTitle } from "../page-title";
import { useLanguage } from "../language";
import { LARGE_PUBLIC_ROOM, rejectEditLink, rejectEditLinkPaste } from "../game/edit-link-guard";

type Tab = "all" | "recommended" | "notice";

const Page = styled.main`
  width: min(1080px, calc(100% - 32px));
  margin: 84px auto 48px;
  color: white;
`;

const Back = styled(Link)`
  color: #1d9bf0;
  text-decoration: none;
`;

const Title = styled.h1`
  margin: 12px 0 16px;
  font-size: 28px;
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
`;

const Tabs = styled.div`
  display: flex;
  gap: 6px;
`;

const TabButton = styled.button<{ $active?: boolean }>`
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#3a3a3a")};
  background: ${({ $active }) => ($active ? "#143044" : "#1a1a1a")};
  color: white;
  border-radius: 999px;
  padding: 6px 12px;
  cursor: pointer;
  font-weight: 700;
`;

const WriteButton = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  background: #1d9bf0;
  color: white;
  font-weight: 700;
  cursor: pointer;
`;

const Board = styled.div`
  overflow-x: auto;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
  background: #161616;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  min-width: 760px;
`;

const Th = styled.th`
  padding: 10px 8px;
  font-size: 12px;
  font-weight: 700;
  color: #9aa4af;
  text-align: center;
  border-bottom: 1px solid #2e2e2e;
  white-space: nowrap;
`;

const Td = styled.td`
  padding: 10px 8px;
  font-size: 13px;
  border-bottom: 1px solid #242424;
  text-align: center;
  color: #c5cdd6;
  vertical-align: middle;
`;

const TitleCell = styled(Td)`
  text-align: left;
  min-width: 280px;
`;

const TitleLink = styled(Link)<{ $notice?: boolean }>`
  color: ${({ $notice }) => ($notice ? "#f39c12" : "white")};
  text-decoration: none;
  font-weight: ${({ $notice }) => ($notice ? 800 : 600)};

  &:hover {
    color: #1d9bf0;
  }
`;

const Badge = styled.span`
  display: inline-flex;
  align-items: center;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #c0392b;
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.03em;
`;

const CommentCount = styled.span`
  margin-left: 6px;
  color: #1d9bf0;
  font-size: 12px;
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
  margin: 0 0 16px;
  padding: 16px;
  background: #161616;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
`;

const Input = styled.input`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  box-sizing: border-box;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 160px;
  padding: 12px;
  border: 1px solid #3a3a3a;
  border-radius: 12px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;

const Check = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #d7dce1;
  font-size: 14px;
`;

const Empty = styled.p`
  margin: 0;
  padding: 24px;
  text-align: center;
  color: #888;
`;

function boardDate(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yy}.${mm}.${dd} ${hh}:${min}`;
}

function sortArticles(articles: ForumArticle[]) {
  return [...articles].sort((left, right) => {
    if (left.notice !== right.notice) return left.notice ? -1 : 1;
    return (
      (right.articleNumber || 0) - (left.articleNumber || 0) ||
      String(right.timestamp).localeCompare(String(left.timestamp))
    );
  });
}

export default function GammaForum() {
  const { t } = useLanguage();
  const { gammaId, forumId } = useParams<{ gammaId: string; forumId: string }>();
  const navigate = useNavigate();
  const [gammaName, setGammaName] = useState("Gamma");
  const [ownerUID, setOwnerUID] = useState("");
  const [forumName, setForumName] = useState("Forum");
  usePageTitle(forumName === "Forum" ? null : forumName);
  const [articles, setArticles] = useState<ForumArticle[]>([]);
  const [tab, setTab] = useState<Tab>("all");
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [notice, setNotice] = useState(false);
  const [people, setPeople] = useState<Record<string, GammaPerson>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const user = auth.currentUser;

  useEffect(() => {
    if (!gammaId || !forumId) return;

    getDoc(doc(db, "gammas", gammaId)).then((snapshot) => {
      if (!snapshot.exists()) return;
      setGammaName(snapshot.data().name || "Gamma");
      setOwnerUID(snapshot.data().ownerUID || "");
    });
    getDoc(doc(db, "gammas", gammaId, "forums", forumId)).then((snapshot) => {
      if (snapshot.exists()) setForumName(snapshot.data().name || "Forum");
    });
    loadPeople(gammaId).then(setPeople).catch((loadError) => console.error(loadError));

    const unsubscribe = onSnapshot(
      query(
        collection(db, "gammas", gammaId, "forums", forumId, "posts"),
        orderBy("timestamp", "desc")
      ),
      (snapshot) => {
        setArticles(snapshot.docs.map((entry) => articleFromData(entry.id, entry.data())));
      },
      (listenError) => {
        console.error(listenError);
        setError("Could not load this forum.");
      }
    );

    return () => unsubscribe();
  }, [gammaId, forumId]);

  const myUid = user?.uid;
  const banned = isBanned(people, myUid);
  const staff = isStaff(people, myUid) || myUid === ownerUID || isOwner(people, myUid);

  const visible = useMemo(() => {
    if (tab === "notice") return sortArticles(articles.filter((article) => article.notice));
    if (tab === "recommended") {
      return sortArticles(
        articles.filter((article) => article.upvoteCount >= FORUM_RECOMMENDED_MIN_UPVOTES)
      );
    }
    const notices = sortArticles(articles.filter((article) => article.notice));
    const rest = sortArticles(articles.filter((article) => !article.notice));
    return [...notices, ...rest];
  }, [articles, tab]);

  const createArticle = async (event: FormEvent) => {
    event.preventDefault();
    const current = auth.currentUser;
    if (!current || !gammaId || !forumId) {
      navigate("/login");
      return;
    }
    if (Object.keys(people).length >= LARGE_PUBLIC_ROOM && rejectEditLink(content, t("board.publicEditWarning"))) {
      return;
    }
    if (!title.trim()) return;
    if (!content.trim()) return;
    if (banned) return;

    setBusy(true);
    setError("");
    try {
      const profile = await getUserDocument(current.uid);
      const nickname = profile?.data()?.nickname || "user";
      await joinGamma(gammaId, current.uid, nickname).catch(() => undefined);
      const forumRef = doc(db, "gammas", gammaId, "forums", forumId);
      const postRef = doc(collection(db, "gammas", gammaId, "forums", forumId, "posts"));
      await runTransaction(db, async (transaction) => {
        const forumSnap = await transaction.get(forumRef);
        const nextNumber = (Number(forumSnap.data()?.postCount) || 0) + 1;
        transaction.set(postRef, {
          title: title.trim(),
          content: content.trim(),
          authorUID: current.uid,
          authorNickname: nickname,
          timestamp: new Date().toISOString(),
          articleNumber: nextNumber,
          views: 0,
          commentCount: 0,
          upvoteCount: 0,
          downvoteCount: 0,
          notice: staff && notice,
        });
        transaction.update(forumRef, { postCount: increment(1) });
      });
      setTitle("");
      setContent("");
      setNotice(false);
      setWriting(false);
      navigate(`/gammas/${gammaId}/forums/${forumId}/posts/${postRef.id}`);
    } catch (createError) {
      console.error(createError);
      setError(createError instanceof Error ? createError.message : "Could not post this article.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Back to={`/gammas/${gammaId}`}>← {gammaName}</Back>
        <Title>{forumName}</Title>
        {banned && <p style={{ color: "#ff8a8a" }}>You are banned from this Gamma.</p>}
        {error && <p style={{ color: "#ff8a8a" }}>{error}</p>}

        <Toolbar>
          <Tabs>
            <TabButton type="button" $active={tab === "all"} onClick={() => setTab("all")}>
              All
            </TabButton>
            <TabButton
              type="button"
              $active={tab === "recommended"}
              onClick={() => setTab("recommended")}
            >
              Recommended
            </TabButton>
            <TabButton type="button" $active={tab === "notice"} onClick={() => setTab("notice")}>
              Notice
            </TabButton>
          </Tabs>
          {!banned && (
            <WriteButton
              type="button"
              onClick={() => {
                if (!auth.currentUser) {
                  navigate("/login");
                  return;
                }
                setWriting((current) => !current);
              }}
            >
              {writing ? "Close" : "Write"}
            </WriteButton>
          )}
        </Toolbar>

        {writing && !banned && (
          <Form onSubmit={createArticle}>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Title"
              maxLength={120}
              required
            />
            <TextArea
              value={content}
              onPaste={(event) => {
                if (Object.keys(people).length < LARGE_PUBLIC_ROOM) return;
                rejectEditLinkPaste(event, t("board.publicEditWarning"));
              }}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Write an article. Markdown and LaTeX are supported."
            />
            {staff && (
              <Check>
                <input
                  type="checkbox"
                  checked={notice}
                  onChange={(event) => setNotice(event.target.checked)}
                />
                Pin as notice
              </Check>
            )}
            <WriteButton type="submit" disabled={busy}>
              {busy ? "Posting..." : "Post article"}
            </WriteButton>
          </Form>
        )}

        <Board>
          <Table>
            <thead>
              <tr>
                <Th style={{ width: 72 }}>No.</Th>
                <Th>Title</Th>
                <Th style={{ width: 140 }}>Author</Th>
                <Th style={{ width: 120 }}>Date</Th>
                <Th style={{ width: 110 }}>Views</Th>
                <Th style={{ width: 110 }}>Upvotes</Th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <Td colSpan={6}>
                    <Empty>No articles yet.</Empty>
                  </Td>
                </tr>
              )}
              {visible.map((article) => (
                <tr key={article.id}>
                  <Td>{article.notice ? "—" : article.articleNumber || "—"}</Td>
                  <TitleCell>
                    {article.notice && <Badge>NOTICE</Badge>}
                    <TitleLink
                      to={`/gammas/${gammaId}/forums/${forumId}/posts/${article.id}`}
                      $notice={article.notice}
                    >
                      {article.title}
                    </TitleLink>
                    {article.commentCount > 0 && (
                      <CommentCount>
                        [<SciCount value={article.commentCount} />]
                      </CommentCount>
                    )}
                  </TitleCell>
                  <Td>
                    <NameWithRole
                      uid={article.authorUID}
                      name={article.authorNickname}
                      people={people}
                    />
                  </Td>
                  <Td>{boardDate(article.timestamp)}</Td>
                  <Td>
                    <SciCount value={article.views} />
                  </Td>
                  <Td>
                    <SciCount value={article.upvoteCount} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Board>
      </Page>
    </>
  );
}
