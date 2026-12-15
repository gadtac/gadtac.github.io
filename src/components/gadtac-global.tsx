import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  doc, 
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch
} from "firebase/firestore";
import { auth, db } from "../firebase";
import { styled } from "styled-components";
import "katex/dist/katex.min.css";
import SideMenu from "./sidemenu";
import { parseAttachments } from "../game/attachments";
import { AttachmentList } from "./attachments";
import { SciCount } from "./sci-count";
import { RatedNickname } from "./rated-nickname";
import { recordUserComment } from "../game/user-progress";
import { ChatMessageBody } from "./chat-message-body";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";
import { rejectEditLink, rejectEditLinkPaste } from "../game/edit-link-guard";
import { useLanguage } from "../language";
import { loadRatingStyle } from "../game/rating-cache";

// Then in your Layout component, replace the TopBar JSX with:

const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: min(720px, 100%);
  min-height: 100vh;
  margin: 0 auto;
  padding: 84px 24px 56px;
  box-sizing: border-box;
  overflow: visible;

  @media (max-width: 860px) {
    padding-right: 76px;
  }
`;


const MarkdownStyles = styled.div`
  > * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }
`;

const StyledLink = styled(Link)`
  text-decoration: none;
  color: inherit;
  font-weight: bold;
  &:hover {
    color: #1d9bf0;
  }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: none;
  margin-top: 8px;
  align-self: stretch;
  box-sizing: border-box;
`;

const TextArea = styled.textarea`
  border: 1px solid #3a3a3a;
  padding: 16px;
  border-radius: 16px;
  font-size: 16px;
  font-family: inherit;
  line-height: 1.5;
  color: white;
  background-color: #0c0c0c;
  width: 100%;
  min-width: 0;
  min-height: 140px;
  box-sizing: border-box;
  resize: vertical;
  &::placeholder {
    font-size: 16px;
  }
  &:focus {
    outline: none;
    border-color: #1d9bf0;
  }
`;

const SubmitBtn = styled.input`
  background-color: #1d9bf0;
  color: white;
  border: none;
  padding: 12px 16px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  width: 100%;
  box-sizing: border-box;
  &:hover,
  &:active {
    opacity: 0.9;
  }
`;

const EpsilonList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: none;
  margin: 28px 0 0;
  padding: 0;
  box-sizing: border-box;
`;



const EpsilonContainer = styled.div`
  background-color: #1a1a1a;
  padding: 14px 16px 12px;
  border-radius: 16px;
  border: 1px solid #2e2e2e;
  color: white;
  width: 100%;
  box-sizing: border-box;
`;

const PostHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
`;

const PostIdentity = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const PostTime = styled.span`
  color: #8b8b8b;
  font-size: 12px;
`;

const PostActions = styled.div`
  display: flex;
  gap: 12px;
  flex-shrink: 0;
`;

const UserInfo = styled.div`
  font-size: 14px;
  color: #aaa;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
`;

const EpsilonContent = styled.div`
  color: white;
  margin-top: 10px;
  word-wrap: break-word;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  max-width: 100%;

  .katex-display {
    overflow-x: auto;
    overflow-y: hidden;
    max-width: 100%;
  }

  /* Add styles for Markdown elements */
  p {
    margin: 0 0 10px;
  }

  h1, h2, h3, h4, h5, h6 {
    margin: 10px 0;
    font-weight: bold;
  }

  ul, ol {
    margin: 10px 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 5px;
  }

  code {
    background-color: #333;
    color: #FFD700;
    padding: 2px 4px;
    border-radius: 4px;
    font-family: monospace;
  }

  pre {
    background-color: #333;
    color: #FFD700;
    padding: 10px;
    border-radius: 5px;
    overflow-x: auto;
  }

  blockquote {
    margin: 10px 0;
    padding-left: 15px;
    border-left: 4px solid #1d9bf0;
    color: #aaa;
    font-style: italic;
  }
  
   em, i {
    font-style: italic;
  }

  strong, b {
    font-weight: bold;
  }
`;


// Add these new styled components
const InteractionContainer = styled.div`
  display: flex;
  justify-content: flex-start;
  gap: 8px;
  margin-top: 8px;
`;

const InteractionButton = styled.button`
  background: none;
  border: none;
  color: #aaa;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  padding: 5px 10px;
  border-radius: 5px;

  &:hover {
    background-color: #333;
  }
`;


const CommentForm = styled.form`
  display: flex;
  flex-direction: column;
  margin-top: 12px;
  gap: 8px;
  width: 100%;
  max-width: none;
  min-width: 0;
  box-sizing: border-box;
`;

const CommentInput = styled.textarea`
  display: block;
  width: 100%;
  min-width: 0;
  min-height: 76px;
  max-height: 220px;
  background-color: #111;
  resize: vertical;
  border: 1px solid #3a3a3a;
  border-radius: 12px;
  padding: 12px 14px;
  color: white;
  font: inherit;
  line-height: 1.45;
  box-sizing: border-box;

  &::placeholder {
    color: #8d8d8d;
  }

  &:focus {
    outline: none;
    border-color: #1d9bf0;
  }
`;

const CommentBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const CommentHint = styled.span`
  color: #777;
  font-size: 12px;
`;

const CommentSubmit = styled.button`
  margin-left: auto;
  background-color: #1d9bf0;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
  flex-shrink: 0;

  &:hover {
    opacity: 0.9;
  }
`;

const EditButton = styled.button`
  margin-left: 10px;
  border: 0;
  background: transparent;
  color: #d7dce1;
  cursor: pointer;
  font-size: 12px;
  padding: 4px 0;
  text-decoration: underline;

  &:hover {
    color: #ffffff;
  }
`;

const CommentsContainer = styled.div`
  margin-top: 12px;
  padding-left: 12px;
  border-left: 2px solid #1d4e89;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const CommentItem = styled.div`
  padding: 10px 12px;
  background-color: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 12px;
`;

const DeleteButton = styled.button`
  margin-left: 10px;
  border: 0;
  background: transparent;
  color: #ff5c66;
  cursor: pointer;
  font-size: 12px;
  padding: 4px 0;
  text-decoration: underline;

  &:hover {
    color: #ff9da3;
  }
`;


const fetchRatings = async (uid: string) => {
  try {
    return (await loadRatingStyle(uid)).color;
  } catch (error) {
    console.error(error);
    return "#ffffff";
  }
};

// ...imports and styled components...

export default function PostEpsilonForm() {
  const { t } = useLanguage();
  const [isLoading, setLoading] = useState(false);
  const [epsilon, setEpsilon] = useState("");
  const [epsilons, setEpsilons] = useState<any[]>([]);
  const [ratings, setRatings] = useState<{ [key: string]: string }>({});
  const [commentInputs, setCommentInputs] = useState<{ [key: string]: string }>({});
  const [showComments, setShowComments] = useState<{ [key: string]: boolean }>({});
  const [comments, setComments] = useState<{ [key: string]: any[] }>({});
  const [likes, setLikes] = useState<{ [key: string]: Set<string> }>({});
  const [editingComment, setEditingComment] = useState<{
    epsilonId: string;
    commentId: string;
  } | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [editingEpsilonId, setEditingEpsilonId] = useState<string | null>(null);
  const [editingEpsilonText, setEditingEpsilonText] = useState("");
  const navigate = useNavigate();
  const user = auth.currentUser;
  const [coinCount, setCoinCount] = useState<number | null>(null);
  // Fetch coin count for current user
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
  // Fetch epsilons
  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "epsilons"), orderBy("timestamp", "desc")),
      async (snapshot) => {
        const newEpsilons = snapshot.docs.map((doc) => doc.data());
        setEpsilons(newEpsilons);

        // Fetch ratings
        const newRatings = await Promise.all(
          newEpsilons.map(async (epsilon) => ({ [epsilon.authorUID]: await fetchRatings(epsilon.authorUID) }))
        );
        setRatings((prev) => ({ ...prev, ...Object.assign({}, ...newRatings) }));

        // Fetch likes and comments for each epsilon
        newEpsilons.forEach(epsilon => {
          const eid = epsilon.id;
          // Likes
          onSnapshot(collection(db, `epsilons/${eid}/likes`), (likeSnap) => {
            setLikes(prev => ({
              ...prev,
              [eid]: new Set(likeSnap.docs.map(doc => doc.id))
            }));
          });
          // Comments
          onSnapshot(
            query(collection(db, `epsilons/${eid}/comments`), orderBy("timestamp", "asc")),
            (commentSnap) => {
              setComments(prev => ({
                ...prev,
                [eid]: commentSnap.docs.map(commentDoc => ({
                  id: commentDoc.id,
                  ...commentDoc.data(),
                }))
              }));
            }
          );
        });
      }
    );
    return () => unsubscribe();
  }, []);

  // Like handler
  const handleLike = async (epsilonId: string) => {
    if (!user) return navigate("/login");
    const likeRef = doc(db, `epsilons/${epsilonId}/likes/${user.uid}`);
    try {
      if (likes[epsilonId]?.has(user.uid)) {
        await deleteDoc(likeRef);
      } else {
       await setDoc(likeRef, { liked: true, userId: user.uid });
      }
    } catch (error) {
      console.error("Error updating likes:", error);
    }
  };

  const handleDeleteComment = async (epsilonId: string, commentId: string) => {
    if (!user || !commentId) return;

    try {
      await deleteDoc(doc(db, "epsilons", epsilonId, "comments", commentId));
    } catch (error) {
      console.error("Error deleting comment:", error);
    }
  };

  const startEditingComment = (epsilonId: string, comment: any) => {
    setEditingComment({ epsilonId, commentId: comment.id });
    setEditingCommentText(comment.text || "");
  };

  const handleUpdateComment = async () => {
    if (!user || !editingComment || !editingCommentText.trim()) return;
    if (rejectEditLink(editingCommentText, t("board.publicEditWarning"))) return;

    try {
      await updateDoc(
        doc(
          db,
          "epsilons",
          editingComment.epsilonId,
          "comments",
          editingComment.commentId
        ),
        { text: editingCommentText.trim() }
      );
      setEditingComment(null);
      setEditingCommentText("");
    } catch (error) {
      console.error("Error updating comment:", error);
    }
  };

  const handleDeleteEpsilon = async (epsilonId: string) => {
    if (!user || !window.confirm("Delete this epsilon and its comments?")) return;

    try {
      const batch = writeBatch(db);
      const commentsSnapshot = await getDocs(
        collection(db, "epsilons", epsilonId, "comments")
      );
      const likesSnapshot = await getDocs(
        collection(db, "epsilons", epsilonId, "likes")
      );

      commentsSnapshot.docs.forEach((comment) => batch.delete(comment.ref));
      likesSnapshot.docs.forEach((like) => batch.delete(like.ref));
      batch.delete(doc(db, "epsilons", epsilonId));
      await batch.commit();
    } catch (error) {
      console.error("Error deleting epsilon:", error);
    }
  };

  const startEditingEpsilon = (epsilon: any) => {
    setEditingEpsilonId(epsilon.id);
    setEditingEpsilonText(epsilon.context || "");
  };

  const handleUpdateEpsilon = async () => {
    if (!user || !editingEpsilonId || !editingEpsilonText.trim()) return;
    if (rejectEditLink(editingEpsilonText, t("board.publicEditWarning"))) return;

    try {
      await updateDoc(doc(db, "epsilons", editingEpsilonId), {
        context: editingEpsilonText.trim(),
      });
      setEditingEpsilonId(null);
      setEditingEpsilonText("");
    } catch (error) {
      console.error("Error updating epsilon:", error);
    }
  };

  // Comment handler
  const handleAddComment = async (epsilonId: string) => {
    if (!user || !commentInputs[epsilonId]?.trim()) return;
    if (rejectEditLink(commentInputs[epsilonId] || "", t("board.publicEditWarning"))) return;
    try {
      const userDoc = (await getDocs(query(collection(db, "users"), where("id", "==", user.uid)))).docs[0]?.data();
      if (!userDoc?.nickname) return navigate("/login");
      const commentRef = doc(collection(db, `epsilons/${epsilonId}/comments`));
      await setDoc(commentRef, {
        text: commentInputs[epsilonId] || "",
        authorNickname: userDoc.nickname,
        authorUID: user.uid,
        timestamp: new Date().toISOString(),
        id: commentRef.id,
      });
      setCommentInputs(prev => ({ ...prev, [epsilonId]: "" }));
      await recordUserComment(user.uid).catch((error) => console.error(error));
    } catch (error) {
      console.error("Error adding comment:", error);
    }
  };

  // Toggle comments
  const toggleComments = (epsilonId: string) => {
    setShowComments(prev => ({
      ...prev,
      [epsilonId]: !prev[epsilonId]
    }));
  };

  // Post epsilon
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!auth.currentUser || isLoading || !epsilon.trim() || epsilon.length > 1024) return;
    if (rejectEditLink(epsilon, t("board.publicEditWarning"))) return;
    setLoading(true);
    try {
      const user = auth.currentUser;
      const userDoc = (await getDocs(query(collection(db, "users"), where("id", "==", user.uid)))).docs[0]?.data();
      if (!userDoc?.nickname) return navigate("/login");
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}-${crypto.randomUUID()}`;
      const docRef = doc(db, "epsilons", id);
      await setDoc(docRef, {
        context: epsilon,
        timestamp: new Date().toISOString(),
        authorNickname: userDoc.nickname,
        authorUID: user.uid,
        id,
      });
      setEpsilon("");
    } catch (error) {
      console.error("Error adding epsilon:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <SideMenu coinCount={coinCount} />
      <Container>
        <Form onSubmit={onSubmit}>
          <TextArea
            rows={5}
            maxLength={1024}
            onChange={(e) => setEpsilon(e.target.value)}
            onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
            value={epsilon}
            placeholder="What is happening?!"
          />
          <AttachProblemWidget onAttach={(problem) => setEpsilon((current) => appendProblemLink(current, problem))} />
          <SubmitBtn type="submit" value={isLoading ? "Posting..." : "Post Epsilon"} />
        </Form>
        <EpsilonList>
          {epsilons.map((epsilon) => (
            <EpsilonContainer key={epsilon.id}>
              <PostHead>
                <PostIdentity>
                  <StyledLink to={`/profile/${epsilon.authorUID}`}>
                    <strong>
                      <RatedNickname uid={epsilon.authorUID} name={epsilon.authorNickname} />
                    </strong>
                  </StyledLink>
                  <PostTime>{new Date(epsilon.timestamp).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</PostTime>
                </PostIdentity>
                {user?.uid === epsilon.authorUID && (
                  <PostActions>
                    <EditButton onClick={() => startEditingEpsilon(epsilon)}>
                      Edit
                    </EditButton>
                    <DeleteButton onClick={() => handleDeleteEpsilon(epsilon.id)}>
                      Delete
                    </DeleteButton>
                  </PostActions>
                )}
              </PostHead>
              <EpsilonContent as={MarkdownStyles}>
                {editingEpsilonId === epsilon.id ? (
                  <CommentForm
                    onSubmit={(event) => {
                      event.preventDefault();
                      handleUpdateEpsilon();
                    }}
                  >
                    <CommentInput
                      value={editingEpsilonText}
                      onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
                      onChange={(event) => setEditingEpsilonText(event.target.value)}
                    />
                    <AttachProblemWidget
                      onAttach={(problem) =>
                        setEditingEpsilonText((current) => appendProblemLink(current, problem))
                      }
                    />
                    <div>
                      <EditButton type="submit">Save epsilon</EditButton>
                      <EditButton
                        type="button"
                        onClick={() => {
                          setEditingEpsilonId(null);
                          setEditingEpsilonText("");
                        }}
                      >
                        Cancel
                      </EditButton>
                    </div>
                  </CommentForm>
                ) : (
                  <>
                    {epsilon.context ? (
                      <ChatMessageBody content={epsilon.context} />
                    ) : parseAttachments(epsilon.attachments).length === 0 ? (
                      <span>No content available</span>
                    ) : null}
                    <AttachmentList attachments={parseAttachments(epsilon.attachments)} />
                  </>
                )}
              </EpsilonContent>
              <InteractionContainer>
                <InteractionButton onClick={() => handleLike(epsilon.id)}>
                  {likes[epsilon.id]?.has(user?.uid ?? "") ? '❤️' : '♡'}
                  <SciCount value={likes[epsilon.id]?.size || 0} />
                </InteractionButton>
                <InteractionButton onClick={() => toggleComments(epsilon.id)}>
                  💬 <SciCount value={comments[epsilon.id]?.length || 0} />
                </InteractionButton>
              </InteractionContainer>
              {showComments[epsilon.id] && (
                <>
                  <CommentForm onSubmit={(e) => {
                    e.preventDefault();
                    handleAddComment(epsilon.id);
                  }}>
                    <CommentInput
                      rows={3}
                      value={commentInputs[epsilon.id] || ""}
                      onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
                      onChange={(e) => setCommentInputs(prev => ({
                        ...prev,
                        [epsilon.id]: e.target.value
                      }))}
                      placeholder="Write a comment"
                    />
                    <CommentBar>
                      <AttachProblemWidget
                        onAttach={(problem) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [epsilon.id]: appendProblemLink(prev[epsilon.id] || "", problem),
                          }))
                        }
                      />
                      <CommentHint>Shift+Enter for a new line</CommentHint>
                      <CommentSubmit type="submit">Post</CommentSubmit>
                    </CommentBar>
                  </CommentForm>
                  <CommentsContainer>
                    {comments[epsilon.id]?.map((comment, i) => (
                      <CommentItem key={comment.id || i}>
                        <UserInfo>
                          <strong>
                            <RatedNickname uid={comment.authorUID} name={comment.authorNickname} />
                          </strong>
                          <PostTime>{new Date(comment.timestamp).toLocaleString()}</PostTime>
                        </UserInfo>
                        {editingComment?.epsilonId === epsilon.id &&
                        editingComment?.commentId === comment.id ? (
                          <CommentForm
                            onSubmit={(event) => {
                              event.preventDefault();
                              handleUpdateComment();
                            }}
                          >
                            <CommentInput
                              rows={3}
                              value={editingCommentText}
                              onPaste={(event) => rejectEditLinkPaste(event, t("board.publicEditWarning"))}
                              onChange={(event) =>
                                setEditingCommentText(event.target.value)
                              }
                            />
                            <CommentBar>
                              <AttachProblemWidget
                                onAttach={(problem) =>
                                  setEditingCommentText((current) => appendProblemLink(current, problem))
                                }
                              />
                              <CommentSubmit type="submit">Save</CommentSubmit>
                              <EditButton
                                type="button"
                                onClick={() => {
                                  setEditingComment(null);
                                  setEditingCommentText("");
                                }}
                              >
                                Cancel
                              </EditButton>
                            </CommentBar>
                          </CommentForm>
                        ) : (
                          <>
                            <ChatMessageBody content={comment.text || ""} />
                            <AttachmentList attachments={parseAttachments(comment.attachments)} />
                          </>
                        )}
                        {user?.uid === comment.authorUID &&
                          editingComment?.commentId !== comment.id && (
                            <>
                              <EditButton
                                onClick={() => startEditingComment(epsilon.id, comment)}
                              >
                                Edit comment
                              </EditButton>
                              <DeleteButton
                                onClick={() => handleDeleteComment(epsilon.id, comment.id)}
                              >
                                Delete comment
                              </DeleteButton>
                            </>
                          )}
                      </CommentItem>
                    ))}
                  </CommentsContainer>
                </>
              )}
            </EpsilonContainer>
          ))}
        </EpsilonList>
      </Container>
    </div>
  );
}
