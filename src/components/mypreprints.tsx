import { useEffect, useState } from "react";

import SideMenu from "./sidemenu";
import { auth, db } from "../firebase";
import { useParams } from "react-router-dom";
import { collection, query, where, getDocs } from "firebase/firestore";
import { createGlobalStyle, styled } from "styled-components";
import { getUserDocument as resolveUserDocument } from "../user-document";
import { SciCount } from "./sci-count";
import { parseAttachments } from "../game/attachments";
import { AttachmentList } from "./attachments";

const Wrapper = styled.div`
  width: 100%;
  min-height: 100vh;
  color: white;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
`;

const GlobalStyle = createGlobalStyle`
  html, body, #root {
    height: 100%;
    margin: 0;
  }
`;

const Title = styled.div`
  font-size: 36px;
  font-weight: bold;
  padding: 20px 40px;
  padding-top: 80px;
  color: rgb(255, 255, 255);
  user-select: none;
`;

const PaperList = styled.div`
  display: flex;
  flex-direction: column;
  padding-left: 12px;
  padding-right: 0;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
`;

const PaperItem = styled.div`
  background-color: #1e1e1e;
  border-radius: 0;
  padding: 16px 20px;
  cursor: pointer;
  border-bottom: 1px solid #333;
  width: 30%;
  box-sizing: border-box;

  &:hover {
    background-color: #262626;
  }
`;

const PaperTitle = styled.div`
  font-size: 18px;
  font-weight: 600;
`;

const PaperDetails = styled.div`
  font-size: 14px;
  margin-top: 10px;
  line-height: 1.6;
  color: #ccc;

  a {
    color: #4eaaff;
    text-decoration: underline;
  }
`;

export default function MyPreprintsPage() {
  const { userNickname } = useParams(); // 이 값은 실제로 userId임
  const [coinCount, setCoinCount] = useState<number | null>(null);
  const [papers, setPapers] = useState<any[]>([]);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [displayName, setDisplayName] = useState<string>("");

  const user = auth.currentUser;

  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;

      try {
        const usersQuery = query(collection(db, "users"), where("id", "==", user.uid));
        const userSnapshot = await getDocs(usersQuery);

        if (!userSnapshot.empty) {
          const userDoc = userSnapshot.docs[0];
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setCoinCount(userData.coins ?? 0);
          } else {
            setCoinCount(0);
          }
        }
      } catch (error) {
        console.error("Error fetching coin count:", error);
        setCoinCount(0);
      }
    };

    fetchCoinCount();
  }, [user]);

  // userNickname이 실제 userId라고 가정하고 nickname(또는 realName) 가져오기
  useEffect(() => {
    const fetchDisplayName = async () => {
      if (!userNickname) return;

      try {
        const userSnap = await resolveUserDocument(userNickname);
        if (userSnap?.exists()) {
          const userData = userSnap.data();
          setDisplayName(userData.nickname ?? userData.realName ?? "Unknown User");
        } else {
          setDisplayName("Unknown User");
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
        setDisplayName("Unknown User");
      }
    };

    fetchDisplayName();
  }, [userNickname]);

  // authorId로 papers 불러오기 (userNickname은 userId임)
  useEffect(() => {
    const fetchPapers = async () => {
      if (!userNickname) return;

      const q = query(collection(db, "papers"), where("authorId", "==", userNickname));
      const snapshot = await getDocs(q);
      const docs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setPapers(docs);
    };
    fetchPapers();
  }, [userNickname]);

  const normalizeLink = (link: string) => {
    return link.startsWith("http://") || link.startsWith("https://") ? link : `https://${link}`;
  };

  return (
    <Wrapper>
      <GlobalStyle />
      <SideMenu coinCount={coinCount} />
      <Title>{displayName ? `${displayName}'s Preprints` : "Loading..."}</Title>
      <br />
      <PaperList>
        {papers.length === 0 && <div>No preprints found.</div>}
        {papers.map((paper, index) => (
          <PaperItem
            key={paper.id}
            onClick={() => setExpandedIndex(expandedIndex === index ? null : index)}
          >
            <PaperTitle>{paper.title}</PaperTitle>
            {expandedIndex === index && (
              <PaperDetails>
                <div>
                  <strong>Abstract:</strong> {paper.abstract}
                </div>
                <div>
                  <strong>Author:</strong> {paper.author}
                </div>
                <div>
                  <strong>Link:</strong>{" "}
                  <a href={normalizeLink(paper.link)} target="_blank" rel="noreferrer">
                    {normalizeLink(paper.link)}
                  </a>
                </div>
                <div>
                  <strong>Tags:</strong> {paper.tags?.map((t: string) => `#${t}`).join(" ")}
                </div>
                <div>
                  <strong>Hearts:</strong> <SciCount value={paper.hearts ?? 0} /> | <strong>Views:</strong> <SciCount value={paper.views ?? 0} />
                  <AttachmentList attachments={parseAttachments(paper.attachments)} />
                </div>
                <div>
                  <strong>Submitted:</strong> {paper.timestamp}
                </div>
              </PaperDetails>
            )}
          </PaperItem>
        ))}
      </PaperList>
    </Wrapper>
  );
}
