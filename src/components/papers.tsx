import { useEffect, useState } from "react";
import styled from "styled-components";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, collection, query, where, or, writeBatch, deleteDoc, getDocs, addDoc, serverTimestamp, onSnapshot, updateDoc } from "firebase/firestore";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { memo } from "react";
import { parseAttachments } from "../game/attachments";
import { AttachmentList } from "./attachments";
import { SciCount } from "./sci-count";
import { RatedNickname } from "./rated-nickname";
import { NAMELESS_SCHOLAR } from "../game/nameless-scholar";

import "katex/dist/katex.min.css"; // add this import near the top
const Wrapper = styled.div`
 display: flex;
  flex-direction: column;
  min-height: 100vh;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 0;

  /* 🔥 혹시 여기 align-items: center 있으면 삭제!! */
`;
const MarkdownWrapper = styled.div`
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

const SearchContainer = styled.div`
  padding: 80px 20px 20px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: stretch; /* changed from center */
  background-color: #111;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 20px;
  padding: 20px;
  width: 100%;
  margin: 0;
  background-color: #111;
  box-sizing: border-box;
`;

const Card = styled.div`
  background-color: #222;
  color: white;
  border-radius: 16px;
  padding: 20px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  height: 100%;
  display: flex;
  flex-direction: column;

  &:hover {
    transform: scale(1.03);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3);
  }

  h3 {
    margin: 0 0 10px;
    font-size: 18px;
    flex-grow: 1;
  }

  p {
    font-size: 14px;
    color: #bbb;
    margin-bottom: 10px;
  }

  .author {
    font-size: 13px;
    color: #888;
    margin-top: auto;
  }
`;


const CenteredMessage = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: white;
  padding: 0 20px;
`;

const PreprintButton = styled.button`
  background-color: #2ec4b6;
  color: white;
  padding: 12px 24px;
  border: none;
  border-radius: 10px;
  font-size: 16px;
  cursor: pointer;
  position: fixed;
  bottom: 20px;
  left: 20px;
  z-index: 100;

  &:hover {
    background-color: #28b3a5;
  }
`;

const PreprintFormContainer = styled.div`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%); /* 중앙 정렬 핵심 */
  width: 30vw; /* 너비는 적당히 */
  height: 70vh; /* 높이도 조절 가능 */
  background-color: #222;
  border-radius: 16px; /* 🔥 모서리 둥글게 */
  z-index: 200;

  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding: 24px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
`;


const ShortInput = styled.input`
  width: 100%;
  padding: 12px 16px;  // Smaller vertical padding
  font-size: 16px;
  border-radius: 8px;
  border: 1px solid #555;
  background-color: #222;
  color: white;
`;


const CloseButton = styled.button` /* Added close button */
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
`;

const FormField = styled.div`
  margin-bottom: 15px;
`;

const Label = styled.label`
  font-size: 16px;
  color: white;
  display: block;
  margin-bottom: 5px;
`;

const Input = styled.input`
  width: 100%;
  padding: 44px 16px; /* Make it taller */
  font-size: 17px;
  border-radius: 8px;
  border: 1px solid #555;
  background-color: #222;
  color: white;
`;


const Textarea = styled.textarea`
  width: 100%;
  padding: 16px 18px;
  font-size: 18px;
  border-radius: 8px;
  border: 1px solid #555;
  background-color: #222;
  color: white;
  min-height: 300px;
  resize: none; /* <-- disables that little resize corner */
  line-height: 1.6;
`;


const TagInput = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;

const Tag = styled.span`
  background-color: #444;
  color: #fff;
  padding: 5px 10px;
  border-radius: 5px;
`;




const SubmitButton = styled.button`
  background-color: #4caf50;
  color: white;
  padding: 12px 24px;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 16px;
  margin-top: 20px;

  display: block;
  margin-left: auto;
  margin-right: auto;

  &:hover {
    background-color: #45a049;
  }
`;


export default function Papers() {
  const navigate = useNavigate();
  const user = auth.currentUser;
  const [coinCount, setCoinCount] = useState<number | null>(null);
  const [nickname, setNickname] = useState<string>("");
  const [papers, setPapers] = useState<any[]>([]);
const [searchTitle, setSearchTitle] = useState("");
const [filterAuthor, setFilterAuthor] = useState("");
const [showAllOnLucky, setShowAllOnLucky] = useState(false);
const [selectedPaper, setSelectedPaper] = useState<any | null>(null);
const currentUserId = auth.currentUser?.uid;
const [editPaperId, setEditPaperId] = useState<string | null>(null);
const [sortOption, setSortOption] = useState("newest");
const handleDelete = async () => {
  if (!selectedPaper || !user) return;
  if (user.uid !== selectedPaper.authorId) {
    alert("You can only delete your own papers.");
    return;
  }

  const confirmDelete = window.confirm("Are you sure you want to delete this paper?");
  if (!confirmDelete) return;

  try {
    const paperRef = doc(db, "papers", selectedPaper.id);
    await deleteDoc(paperRef);
    alert("Paper deleted successfully.");
    setSelectedPaper(null);
  } catch (error) {
    console.error("Error deleting paper:", error);
    alert("Failed to delete paper.");
  }
};

// Add this interface at the top of your file
interface UserData {
  id: string;
  nickname: string;
}

// Inside your Papers component, add this state
const [userData, setUserData] = useState<Record<string, UserData>>({});

// Add this useEffect to fetch all user data when component mounts
useEffect(() => {
  const fetchAllUserData = async () => {
    try {
      const usersRef = collection(db, "users");
      const snapshot = await getDocs(usersRef);
      
      const usersMap: Record<string, UserData> = {};
      snapshot.forEach(doc => {
        const data = doc.data();
        if (data.id) {
          usersMap[data.id] = {
            id: data.id,
            nickname: data.nickname || NAMELESS_SCHOLAR
          };
        }
      });
      
      setUserData(usersMap);
    } catch (error) {
      console.error("Error fetching user data:", error);
    }
  };

  fetchAllUserData();
}, []);
const AuthorName = memo(function AuthorName({ 
  authorId,
  userData
}: { 
  authorId: string, 
  userData: Record<string, UserData> 
}) {
  return (
    <RatedNickname
      uid={authorId}
      name={userData[authorId]?.nickname || NAMELESS_SCHOLAR}
    />
  );
});

const hearted = selectedPaper?.heartedUsers?.includes(currentUserId);
const handleCardClick = async (paper: any) => {
  if (!user) {
    alert("You must be logged in.");
    return;
  }

  // =========================================================
  // 1. 논문 열람을 가장 먼저 처리
  // 조회수 처리에 문제가 생겨도 열람창은 정상적으로 열려야 함
  // =========================================================
  setSelectedPaper(paper);

  // =========================================================
  // 2. 조회수 처리는 별도로 실행
  // =========================================================
  try {
    const paperRef = doc(db, "papers", paper.id);
    const snap = await getDoc(paperRef);

    if (!snap.exists()) {
      console.error("Paper does not exist:", paper.id);
      return;
    }

    const data = snap.data();
    const viewers: string[] = Array.isArray(data.viewers)
      ? data.viewers
      : [];

    // 이미 본 사용자는 조회수 증가시키지 않음
    if (viewers.includes(user.uid)) {
      return;
    }

    const newViews = (data.views || 0) + 1;
    const newViewers = [...viewers, user.uid];

    await updateDoc(paperRef, {
      views: newViews,
      viewers: newViewers,
    });

    // 현재 모달에 열려 있는 논문이 동일한 논문이면
    // 화면의 조회수도 즉시 업데이트
    setSelectedPaper((current: any) => {
      if (!current || current.id !== paper.id) {
        return current;
      }

      return {
        ...current,
        views: newViews,
        viewers: newViewers,
      };
    });
  } catch (error) {
    // 조회수 실패가 논문 열람을 방해하지 않도록 함
    console.error("Error updating paper views:", error);
  }
};



const handleHeart = async () => {
  if (!selectedPaper || !user) return;

  const currentUserId = user.uid;
  const paperRef = doc(db, "papers", selectedPaper.id);

  try {
    const paperSnap = await getDoc(paperRef);

    if (!paperSnap.exists()) {
      console.error("Paper does not exist.");
      return;
    }

    const paperData = paperSnap.data();

    const heartedUsers: string[] = Array.isArray(paperData.heartedUsers)
      ? paperData.heartedUsers
      : [];

    const currentHearts =
      typeof paperData.hearts === "number"
        ? paperData.hearts
        : 0;

    const alreadyHearted = heartedUsers.includes(currentUserId);

    let updatedHeartedUsers: string[];
    let newHearts: number;

    if (alreadyHearted) {
      // -----------------------------------------
      // Unheart
      // -----------------------------------------
      updatedHeartedUsers = heartedUsers.filter(
        (uid) => uid !== currentUserId
      );

      newHearts = Math.max(0, currentHearts - 1);
    } else {
      // -----------------------------------------
      // Heart
      // -----------------------------------------
      updatedHeartedUsers = [
        ...heartedUsers,
        currentUserId
      ];

      newHearts = currentHearts + 1;
    }

    await updateDoc(paperRef, {
      hearts: newHearts,
      heartedUsers: updatedHeartedUsers,
    });

    // -----------------------------------------
    // 현재 모달 상태 즉시 업데이트
    // -----------------------------------------
    setSelectedPaper((current: any) => {
      if (!current || current.id !== selectedPaper.id) {
        return current;
      }

      return {
        ...current,
        hearts: newHearts,
        heartedUsers: updatedHeartedUsers,
      };
    });

  } catch (error) {
    console.error("Error updating heart:", error);
  }
};



useEffect(() => {
  const unsubscribe = onSnapshot(collection(db, "papers"), (snapshot) => {
    const paperData = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    setPapers(paperData);
  });

  return () => unsubscribe();
}, []);

const [hasSearched, setHasSearched] = useState(false);

useEffect(() => {
  setShowAllOnLucky(false);
}, [searchTitle, filterAuthor]);

const filteredPapers = papers.filter((paper) => {
  const titleMatch = searchTitle.trim() === "" || paper.title.toLowerCase().includes(searchTitle.toLowerCase());
  const authorMatch = filterAuthor.trim() === "" || paper.authorNickname.toLowerCase().includes(filterAuthor.toLowerCase());
  return titleMatch && authorMatch;
});
const sortedPapers = [...(showAllOnLucky ? papers : filteredPapers)].sort((a, b) => {
  switch (sortOption) {
    case "newest":
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    case "oldest":
      return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    case "mostHearts":
      return (b.hearts || 0) - (a.hearts || 0);
    case "mostViews":
      return (b.views || 0) - (a.views || 0);
    default:
      return 0;
  }
});
// Move this outside the Papers component (top of file)
const globalNicknameCache: Record<string, string> = {};
// Add this at the top of your file
const nicknameService = {
  cache: new Map<string, string>(),
  
  async getNickname(authorId: string): Promise<string> {
    if (!authorId) return "Nameless Scholar";
    
    // Return cached value if available
    if (this.cache.has(authorId)) {
      return this.cache.get(authorId)!;
    }
    
    // Otherwise fetch from Firestore
    try {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("id", "==", authorId));
      const snapshot = await getDocs(q);
      
      const nick = snapshot.empty
        ? "Nameless Scholar"
        : (snapshot.docs[0].data().nickname || "Nameless Scholar");
      
      // Cache the result
      this.cache.set(authorId, nick);
      return nick;
    } catch (error) {
      console.error("Error fetching nickname:", error);
      return NAMELESS_SCHOLAR;
    }
  }
};
const AuthorDisplay = memo(function AuthorDisplay({ authorId }: { authorId: string }) {
  const [nickname, setNickname] = useState("...");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    
    const loadNickname = async () => {
      if (!authorId) return;
      
      setIsLoading(true);
      const nick = await nicknameService.getNickname(authorId);
      if (isMounted) {
        setNickname(nick);
        setIsLoading(false);
      }
    };
    
    loadNickname();
    
    return () => {
      isMounted = false;
    };
  }, [authorId]);

  return <span>{isLoading ? "..." : <RatedNickname uid={authorId} name={nickname} />}</span>;
});

  const [showForm, setShowForm] = useState<boolean>(false);
  const [formData, setFormData] = useState({
    title: "",
    abstract: "",
    link: "",
    realName: "",
    tags: [] as string[],
    citationText: "",  // ← ADD THIS
    timestamp: ""
  });


  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }
  }, [user]);

  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;

      try {
        const usersQuery = query(
          collection(db, "users"),
          where("id", "==", auth.currentUser?.uid)
        );
        const userSnapshot = await getDocs(usersQuery);

        if (!userSnapshot.empty) {
          const userDoc = userSnapshot.docs[0];
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setCoinCount(userData.coins ?? 0);
            setNickname(userData.nickname ?? "Unknown");
          } else {
            setCoinCount(0);
            setNickname("Unknown");
          }
        }
      } catch (error) {
        console.error("Error fetching coin count:", error);
        setCoinCount(0);
        setNickname("Unknown");
      }
    };

    fetchCoinCount();
  }, [user]);

 const handleTagChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const value = e.target.value;
  setTagInput(value);

  // Split on spaces
  if (value.endsWith(" ") || value.endsWith(",")) {
    const words = value.trim().split(/[\s#]+/); // splits on spaces or #
    const last = words[words.length - 1];

    if (last && !formData.tags.includes(last)) {
      setFormData({
        ...formData,
        tags: [...formData.tags, last],
      });
    }

    setTagInput(""); // clear input
  }
};


  const removeTag = (index: number) => {
    setFormData({
      ...formData,
      tags: formData.tags.filter((_, i) => i !== index)
    });
  };

  const isValidUrl = (url: string) => {
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  if (
    !formData.title.trim() ||
    !formData.abstract.trim() ||
    !formData.realName.trim() ||
    !formData.citationText.trim() ||
    formData.tags.length === 0
  ) {
    alert("Please fill in every field before submitting.");
    return;
  }

  if (!formData.link.trim()) {
    alert("Add a paper link.");
    return;
  }

  if (formData.link.trim() && !isValidUrl(formData.link)) {
    alert("Please enter a valid URL starting with http:// or https://.");
    return;
  }

  try {
    function getKSTTimestamp() {
      const date = new Date();
      const kstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);
      const year = kstDate.getUTCFullYear();
      const month = kstDate.getUTCMonth() + 1;
      const day = kstDate.getUTCDate();
      let hour = kstDate.getUTCHours();
      const minute = kstDate.getUTCMinutes();
      const second = kstDate.getUTCSeconds();
      const ampm = hour >= 12 ? "PM" : "AM";
      hour = hour % 12;
      if (hour === 0) hour = 12;
      const twoDigit = (num: number) => num.toString().padStart(2, "0");
      return `${year}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")} ${ampm} ${hour}:${twoDigit(minute)}:${twoDigit(second)} UTC+9`;
    }

    const payload = {
  abstract: formData.abstract,
  authorId: user?.uid,
  author: formData.realName,
  link: formData.link.trim(),
  tags: formData.tags,
  timestamp: new Date().toISOString(),
  title: formData.title,
  citationText: formData.citationText || "",
};


    if (editPaperId) {
      const ref = doc(db, "papers", editPaperId);
      await updateDoc(ref, payload);
      alert("Paper updated!");
    } else {
      const ref = await addDoc(collection(db, "papers"), {
        ...payload,
        hearts: 0,
        views: 0,
      });
      console.log("Paper submitted with ID: ", ref.id);
      alert("Paper submitted successfully!");
    }

    setShowForm(false);
    setFormData({ title: "", abstract: "", link: "", realName: "", tags: [], citationText: "", timestamp: "" });
    setTagInput("");
    setEditPaperId(null); // reset edit mode
  } catch (error) {
    console.error("Error saving paper:", error);
    alert("Failed to save paper.");
  }
};

function getEnglishKSTTimestamp() {
  const date = new Date();
  const kstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);

  return kstDate.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }) + " KST";
}

  return (
    <Wrapper>
   <SearchContainer>
<form
  onSubmit={(e) => e.preventDefault()}
  style={{ width: '100%', marginBottom: '20px', padding: '0 20px' }}
>

    <input
      type="text"
      placeholder="Search by title"
      value={searchTitle}
      onChange={(e) => setSearchTitle(e.target.value)}
      style={{
        padding: "14px",
        borderRadius: "8px",
        border: "1px solid #888",
        fontSize: "16px",
        width: "100%",
        marginBottom: "10px",
        backgroundColor: "#222",
        color: "white",
      }}
    />
    <input
      type="text"
      placeholder="Filter by author"
      value={filterAuthor}
      onChange={(e) => setFilterAuthor(e.target.value)}
      style={{
        padding: "14px",
        borderRadius: "8px",
        border: "1px solid #888",
        fontSize: "16px",
        width: "100%",
        backgroundColor: "#222",
        color: "white",
      }}
    />
  </form>
  <div style={{ marginTop: "10px" }}>
  <label htmlFor="sort" style={{ color: "white", marginRight: "10px" }}>
    Align by:
  </label>
  <select
    id="sort"
    value={sortOption}
    onChange={(e) => setSortOption(e.target.value)}
    style={{
      padding: "10px",
      borderRadius: "8px",
      backgroundColor: "#222",
      color: "white",
      border: "1px solid #888",
    }}
  >
    <option value="newest">🕐 Newest</option>
    <option value="oldest">📜 Oldest</option>
    <option value="mostHearts">❤️ Most Hearts</option>
    <option value="mostViews">👁️ Most Views</option>
  </select>
</div>

</SearchContainer>

<Grid>
  {(showAllOnLucky ? papers : filteredPapers).length === 0 ? (
    <div style={{ color: "gray", textAlign: "center", gridColumn: "1 / -1" }}>
      No papers found.
    </div>
  ) : (
    sortedPapers.map((paper) => (

   <Card key={paper.id} onClick={() => handleCardClick(paper)}>
  <h3>{paper.title}</h3>
  <p>{paper.abstract.length > 180 ? paper.abstract.slice(0, 180) + "..." : paper.abstract}</p>
  <div className="author">By <AuthorName authorId={paper.authorId} userData={userData} /></div>
</Card>
    ))
  )}
</Grid>


      <SideMenu coinCount={coinCount} />
      <CenteredMessage>
        {!showForm && (
          <PreprintButton onClick={() => setShowForm(true)}>Submit Preprint</PreprintButton>
        )}
        {showForm && (
          <PreprintFormContainer>
            <CloseButton onClick={() => setShowForm(false)}>×</CloseButton>
       
<form
  onSubmit={handleSubmit}
  style={{ width: '100%', marginBottom: '20px', padding: '0 20px' }}
>

              <FormField>
                <Label>Title</Label>
                <Input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  required
                />
              </FormField>
              <FormField>
                <Label>Abstract</Label>
                <Textarea
                  value={formData.abstract}
                  onChange={(e) =>
                    setFormData({ ...formData, abstract: e.target.value })
                  }
                  required
                />
              </FormField>
              <FormField>
                <Label>Author (Your nickname is {nickname})</Label>
                <Input type="text" value={nickname} readOnly />
              </FormField>
              <FormField>
                <Label>Real Name</Label>
                <Input
                  type="text"
                  value={formData.realName}
                  onChange={(e) =>
                    setFormData({ ...formData, realName: e.target.value })
                  }
                  required
                />
              </FormField>
              <FormField>
                <Label>Link to Paper</Label>
                <Input
                  type="text"
                  inputMode="url"
                  value={formData.link}
                  onChange={(e) =>
                    setFormData({ ...formData, link: e.target.value })
                  }
                />
              </FormField>
              <FormField>
  <Label>Citation Text</Label>
  <Textarea

  value={formData.citationText || ""}
  onChange={(e) =>
    setFormData({ ...formData, citationText: e.target.value })
  }
  placeholder="Enter citation text (optional)"
/>

</FormField>

              <FormField>
                <Label>Tags (type space to separate)</Label>
                <TagInput>
                  {formData.tags.map((tag, index) => (
                    <Tag key={index}>
                      #{tag}
                      <button 
                        onClick={(e) => {
                          e.preventDefault();
                          removeTag(index);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ff6b6b',
                          marginLeft: '5px',
                          cursor: 'pointer'
                        }}
                      >
                        ×
                      </button>
                    </Tag>
                  ))}
                </TagInput>
                <Input
                  type="text"
                  value={tagInput}
                  onChange={handleTagChange}
                  placeholder="Type tags followed by #"
                />
              </FormField>
              <SubmitButton type="submit">Submit Paper</SubmitButton>
            </form>
          </PreprintFormContainer>
        )}
      </CenteredMessage>
  {selectedPaper && (
  <div
    style={{
      position: "fixed",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: "60vw",
      height: "70vh",
      backgroundColor: "#222",
      color: "white",
      padding: "32px",
      borderRadius: "16px",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      zIndex: 300,
      boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
    }}
  >
   <h1 style={{ fontSize: "28px", textAlign: "center", marginBottom: "20px" }}>
  {selectedPaper.title}
</h1>
<div style={{ textAlign: "center", color: "#888", marginBottom: "10px", fontSize: "14px" }}>
  📅 Submitted on: {new Date(selectedPaper.timestamp).toLocaleString("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }) + " KST"}
</div>




<div
  style={{
    flex: 1,
    overflowY: "auto",
    fontSize: "18px",
    lineHeight: 1.6,
    paddingRight: "10px",
    marginBottom: "20px",
  }}
>
  <MarkdownWrapper>

<ReactMarkdown
  children={selectedPaper.abstract}
  remarkPlugins={[remarkMath, remarkGfm, remarkBreaks]}
  rehypePlugins={[rehypeKatex]}
/>

  </MarkdownWrapper>
</div>
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-end",
        marginTop: "auto",
      }}
    >
<div style={{ fontSize: "14px", color: "#ccc" }}>
  👤 <strong><AuthorName authorId={selectedPaper.authorId} userData={userData} /></strong>
  <br /><br />
  👁️ Views: <SciCount value={selectedPaper.views ?? 0} /> <br />
  ❤️ Hearts: <SciCount value={selectedPaper.hearts ?? 0} />
  <AttachmentList attachments={parseAttachments(selectedPaper.attachments)} />
</div>
      <div style={{ display: "flex", gap: "10px" }}>
        <button
          style={{
            backgroundColor: "#4caf50",
            color: "white",
            padding: "10px 16px",
            borderRadius: "8px",
            cursor: "pointer",
            border: "none",
          }}
          onClick={() => window.open(selectedPaper.link, "_blank")}
        >
          View Preprint
        </button>

       
<button
  style={{
    backgroundColor: hearted ? "#9c27b0" : "#e91e63",
    color: "white",
    padding: "10px 16px",
    borderRadius: "8px",
    cursor: "pointer",
    border: "none",
  }}
  onClick={handleHeart}
>
  {hearted ? "💔 Unheart" : "❤️ Heart"}
</button>
<button
  style={{
    backgroundColor: "#ff9800",
    color: "white",
    padding: "10px 16px",
    borderRadius: "8px",
    cursor: "pointer",
    border: "none",
  }}
  onClick={() => {
    if (selectedPaper.citationText) {
      navigator.clipboard.writeText(selectedPaper.citationText);
      alert("Citation copied to clipboard!");
    } else {
      alert("No citation provided by the author.");
    }
  }}
>
  📖 Cite
</button>


{user?.uid === selectedPaper.authorId && (
  <button
    style={{
      backgroundColor: "#2196f3",
      color: "white",
      padding: "10px 16px",
      borderRadius: "8px",
      cursor: "pointer",
      border: "none",
    }}
    onClick={() => {
  setFormData({
    title: selectedPaper.title,
    abstract: selectedPaper.abstract,
    link: selectedPaper.link,
    realName: selectedPaper.author,
    tags: selectedPaper.tags || [],
    citationText: selectedPaper.citationText || "",
    timestamp: new Date().toISOString() // or just Date.now()
  });
  setEditPaperId(selectedPaper.id); // ← track editing paper
  setShowForm(true);
  setSelectedPaper(null);
}}

  >
    ✏️ Edit
  </button>
)}
{user?.uid === selectedPaper.authorId && (
  <button
    style={{
      backgroundColor: "#b71c1c",
      color: "white",
      padding: "10px 16px",
      borderRadius: "8px",
      cursor: "pointer",
      border: "none",
    }}
    onClick={handleDelete}
  >
    🗑️ Delete
  </button>
)}


        <button
          onClick={() => setSelectedPaper(null)}
          style={{
            backgroundColor: "#555",
            color: "white",
            border: "none",
            borderRadius: "8px",
            padding: "10px 16px",
            cursor: "pointer",
          }}
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}


    </Wrapper>
  );
}