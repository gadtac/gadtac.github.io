import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  doc, getDoc, collection, query, where, getDocs, 
  Timestamp, orderBy, limit, startAfter, updateDoc
} from "firebase/firestore";
import { db, auth } from "../firebase";
import styled, { createGlobalStyle } from "styled-components";
import { User } from "firebase/auth";
import SideMenu from "./sidemenu";
import {
  contestTimeLeftMs,
  contestWindow,
  delayedResultForUser,
  delayedScoreMapFromProblems,
  problemIsInstant,
} from "../game/contest-spec";

const GlobalStyle = createGlobalStyle`
  html, body {
    width: 80%;
    height: 100%;
    margin: 0;
    padding: 0;
    overflow-x: hidden;
  }
  #root {
    width: 100%;
    height: 100%;
  }
`;

interface ContestInfo {
  id: string;
  title: string;
  date: string;
  registered: boolean;
}

interface ProblemInfo {
  id: string;
  title: string;
  numSolvers: number;
  numSubmissions: number;
  solved: boolean;
  upsolved: boolean;
  difficulty: number;
}

interface ScoreboardUser {
  id: string; // User UID
  docId: string; // Document ID in users collection
  nickname: string;
  score: number;
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  width: 100%;
`;

const ContentContainer = styled.div`
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  padding: 20px;
  box-sizing: border-box;
`;

const ProblemTable = styled.table`
  width: 100%;
  margin: 30px auto;
  border-collapse: collapse;
  background-color: #1a1a1a;
`;

const TableHeader = styled.th`
  border: 1px solid #444;
  padding: 16px;
  background-color: #333;
  color: white;
  font-size: 18px;
`;

const ScoreDisplay = styled.div`
  margin: 20px 0;
  padding: 10px;
  background-color: #333;
  color: white;
  font-size: 18px;
  border-radius: 8px;
  width: 100%;
  max-width: 400px;
  text-align: center;
  font-weight: bold;
`;

const TableCell = styled.td`
  border: 1px solid #444;
  padding: 16px;
`;

const TableRow = styled.tr.withConfig({
  shouldForwardProp: (prop) => prop !== "clickable" && prop !== "solved"
})<{ clickable?: boolean; solved?: boolean }>`
  background-color: ${({ solved }) => (solved ? "#224422" : "#222")};

  &:nth-child(even) {
    background-color: ${({ solved }) => (solved ? "#224422" : "#111")};
  }

  ${({ clickable, solved }) =>
    clickable &&
    `
    cursor: pointer;
    &:hover {
      background-color: ${solved ? "#336633" : "#2a2a2a"};
    }
  `}
`;

const Button = styled.button`
  background-color: #4CAF50;
  border: none;
  color: white;
  padding: 10px 20px;
  text-align: center;
  text-decoration: none;
  display: inline-block;
  font-size: 16px;
  margin: 10px 2px;
  cursor: pointer;
  border-radius: 5px;
  transition: background-color 0.3s;

  &:hover {
    background-color: #45a049;
  }
`;

const ModalOverlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.7);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
`;

const ModalContent = styled.div`
  background-color: #1a1a1a;
  padding: 20px;
  border-radius: 10px;
  width: 80%;
  max-width: 800px;
  max-height: 80vh;
  overflow-y: auto;
  position: relative;
`;

const CloseButton = styled.button`
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
`;

const ScoreboardTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  margin-top: 20px;
`;

const ScoreboardHeader = styled.th`
  padding: 12px;
  text-align: left;
  background-color: #333;
  color: white;
  border-bottom: 2px solid #444;
`;

const ScoreboardRow = styled.tr<{ highlight?: boolean }>`
  background-color: ${props => props.highlight ? '#224422' : '#1a1a1a'};
  border-bottom: 1px solid #444;

  &:nth-child(even) {
    background-color: ${props => props.highlight ? '#224422' : '#222'};
  }
`;

const ScoreboardCell = styled.td`
  padding: 12px;
`;

const UserInfoCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const UserNickname = styled.span`
  font-weight: bold;
`;

const UserId = styled.span`
  font-size: 0.8em;
  color: #aaa;
`;

const UserDocId = styled.span`
  font-size: 0.7em;
  color: #666;
`;

export default function ContestPage() {
  const { contestId } = useParams<{ contestId: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [timeLeftMs, setTimeLeftMs] = useState<number | null>(null);
  const [delayedExtras, setDelayedExtras] = useState<Record<string, number>>({});
  const [problems, setProblems] = useState<ProblemInfo[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [previousContests, setPreviousContests] = useState<ContestInfo[]>([]);
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [scoreboardData, setScoreboardData] = useState<ScoreboardUser[]>([]);
  const [loadingScoreboard, setLoadingScoreboard] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [userRank, setUserRank] = useState<number | null>(null); // Track user's rank
  const pageScoreboardData = scoreboardData.slice(
    (currentPage - 1) * 100,
    currentPage * 100
  );
  const fetchScoreboardData = async () => {
    setLoadingScoreboard(true);
    try {
      if (!contestId) return;
  
      const contestRef = doc(db, "contests", contestId);
      const contestSnap = await getDoc(contestRef);
  
      if (contestSnap.exists()) {
        const contestData = contestSnap.data();
        const registeredUsers = contestData.registered || [];
        const { endingAt } = contestWindow(contestData);
        const ended = !endingAt || Date.now() >= endingAt;
        let extras = delayedExtras;
        if (ended && Object.keys(extras).length === 0) {
          const problemSnaps = await Promise.all(
            (contestData.problems || []).map((pid: string) => getDoc(doc(db, "localProblems", pid)))
          );
          extras = delayedScoreMapFromProblems(
            problemSnaps.filter((snap) => snap.exists()).map((snap) => snap.data() as Record<string, unknown>)
          );
          setDelayedExtras(extras);
        }
  
        // Batch the queries if more than 10 users (Firestore 'in' query limit)
        const batchSize = 10;
        const userBatches = [];
        for (let i = 0; i < registeredUsers.length; i += batchSize) {
          userBatches.push(registeredUsers.slice(i, i + batchSize));
        }
  
        const userMap: Record<string, { nickname: string, docId: string }> = {};
  
        // Process each batch
        for (const batch of userBatches) {
          const userIds = batch.map(user => user.id); // Use 'id' here
          const usersCollection = collection(db, "users");
          const userQuery = query(usersCollection, where("id", "in", userIds)); // Use 'id' here
          const userSnaps = await getDocs(userQuery);
  
          userSnaps.forEach(doc => {
            const data = doc.data();
            userMap[data.id] = {  // Use 'id' here instead of 'uid'
              nickname: data.nickname || "Anonymous",
              docId: doc.id
            };
          });
        }
  
        // Create scoreboard data
        const scoreboardData = registeredUsers.map(user => ({
          id: user.id,
          docId: userMap[user.id]?.docId || "unknown",
          nickname: userMap[user.id]?.nickname || "Anonymous",
          score: user.score + (ended ? extras[user.id] || 0 : 0)
        }));
  
        // Sort by score (descending)
        const sortedScoreboard = [...scoreboardData].sort((a, b) => b.score - a.score);
        
        // Calculate total pages for pagination
        setTotalPages(Math.ceil(sortedScoreboard.length / 100));

        // Set user rank
        const userRank = sortedScoreboard.findIndex(user => user.id === auth.currentUser?.uid) + 1;
        setUserRank(userRank);

        setScoreboardData(sortedScoreboard);
      }
    } catch (error) {
      console.error("Error fetching scoreboard:", error);
      setError("Failed to load scoreboard data.");
    } finally {
      setLoadingScoreboard(false);
    }
  };

  
  
  const handlePageChange = (newPage: number) => {
    if (newPage < 100 || newPage > totalPages) return;
    setCurrentPage(newPage);
  };
  useEffect(() => {
    const fetchUserData = async () => {
      const user = auth.currentUser;
      if (!user) {
        navigate("/login");
        return;
      }
  
      // SideMenu should be rendered in the returned JSX, not inside effects

      try {
        if (!contestId) {
          setError("Invalid contest ID.");
          return;
        }

        const contestRef = doc(db, "contests", contestId);
        const contestSnap = await getDoc(contestRef);

        if (!contestSnap.exists()) {
          setError("Contest not found.");
          return;
        }

        const contestData = contestSnap.data();
        const { startedOn, endingAt } = contestWindow(contestData);
        if (startedOn && Date.now() < startedOn) {
          setError("This contest has not started yet.");
          return;
        }
        const registered = contestData.registered || [];
        const userEntry = registered.find((entry: any) => entry.id === user.uid);

        if (!userEntry) {
          setError("You are not registered for this contest.");
          return;
        }

        const ended = !endingAt || Date.now() >= endingAt;
        if (auth.currentUser) {
          if (contestData.timingMode === "personal") {
            const sessions = contestData.sessions && typeof contestData.sessions === "object"
              ? contestData.sessions
              : {};
            if (!sessions[auth.currentUser.uid]) {
              await updateDoc(contestRef, {
                [`sessions.${auth.currentUser.uid}`]: Timestamp.now(),
              });
              contestData.sessions = {
                ...sessions,
                [auth.currentUser.uid]: Timestamp.now(),
              };
            }
          }
          setTimeLeftMs(contestTimeLeftMs(contestData, auth.currentUser.uid));
        }

        const problemIds = contestData.problems || [];
        const problemDifficulties = contestData.scores || [];

        const problemPromises = problemIds
          .filter((pid: string) => pid)
          .map(async (pid: string, index: number) => {
            try {
              const problemRef = doc(db, "localProblems", pid);
              const problemSnap = await getDoc(problemRef);

              if (problemSnap.exists()) {
                const data = problemSnap.data();
                const solverNames: string[] = data.solvers || [];
                const upsolverNames: string[] = data.upsolvers || [];
                const delayed = delayedResultForUser(data, user.uid);
                const instant = problemIsInstant(contestData, data);
                const solved = instant
                  ? solverNames.includes(user.uid)
                  : ended && delayed?.correct === true;
                const upsolved = upsolverNames.includes(user.uid);

                return {
                  raw: data as Record<string, unknown>,
                  info: {
                    id: pid,
                    title: data.title || "Untitled",
                    numSolvers:
                      instant || ended
                        ? instant
                          ? data.numSolvers || 0
                          : Object.values((data.delayedResults || {}) as Record<string, { correct?: boolean }>)
                              .filter((entry) => entry?.correct === true).length
                        : 0,
                    numSubmissions: data.numSubmissions || 0,
                    solved: solved,
                    upsolved: upsolved,
                    difficulty: problemDifficulties[index] || "Unknown",
                  },
                };
              }
              return {
                raw: null,
                info: {
                  id: pid,
                  title: "Problem not found",
                  numSolvers: 0,
                  numSubmissions: 0,
                  solved: false,
                  upsolved: false,
                  difficulty: "Error loading difficulty",
                },
              };
            } catch (error) {
              console.error(`Error fetching problem with ID ${pid}:`, error);
              return {
                raw: null,
                info: {
                  id: pid,
                  title: "Error loading problem",
                  numSolvers: 0,
                  numSubmissions: 0,
                  solved: false,
                  upsolved: false,
                  difficulty: "Error",
                },
              };
            }
          });

        const loaded = await Promise.all(problemPromises);
        const extras = ended
          ? delayedScoreMapFromProblems(loaded.flatMap((entry) => (entry.raw ? [entry.raw] : [])))
          : {};
        setDelayedExtras(extras);
        setScore(userEntry.score + (extras[user.uid] || 0));
        setProblems(loaded.map((entry) => entry.info));
      } catch (err) {
        console.error("Error loading contest data:", err);
        setError("Failed to load contest data.");
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [contestId, navigate]);

  useEffect(() => {
    if (timeLeftMs == null) return undefined;
    const timer = window.setInterval(() => {
      setTimeLeftMs((current) => (current == null ? current : Math.max(0, current - 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timeLeftMs == null]);

  if (error) {
    return <div style={{ color: "red", fontWeight: "bold" }}>{error}</div>;
  }

  return (
    <>
      <GlobalStyle />
      <SideMenu />
      <Wrapper>
        <ContentContainer>
          <h1 style={{ fontSize: "36px", fontWeight: "bold" }}>Problem List</h1>

          {timeLeftMs !== null && (
            <ScoreDisplay>
              Time left: {timeLeftMs <= 0 ? "ended" : `${Math.floor(timeLeftMs / 60000)}m ${Math.floor((timeLeftMs % 60000) / 1000)}s`}
            </ScoreDisplay>
          )}

          {score !== null && (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '20px' }}>
              <ScoreDisplay>
                Your Score: {score}
              </ScoreDisplay>
              <Button 
                onClick={() => {
                  setShowScoreboard(true);
                  fetchScoreboardData();
                }}
              >
                Show Scoreboard
              </Button>
            </div>
          )}

          <ProblemTable>
            <thead>
              <tr>
                <TableHeader>#</TableHeader>
                <TableHeader>Title</TableHeader>
                <TableHeader>Submissions</TableHeader>
                <TableHeader>Solvers</TableHeader>
                <TableHeader>Difficulty</TableHeader>
              </tr>
            </thead>
            <tbody>
              {problems.map((problem, index) => (
                <TableRow
                  key={problem.id}
                  clickable
                  solved={problem.solved}
                  style={{
                    backgroundColor: problem.upsolved
                      ? "#3311fe"
                      : problem.solved
                      ? "#224422"
                      : "#222",
                  }}
                  onClick={() => {
                    if (timeLeftMs !== null && timeLeftMs <= 0) return;
                    navigate(`/view-local-problem/${problem.id}`);
                  }}
                >
                  <TableCell>{String.fromCharCode(65 + index)}</TableCell>
                  <TableCell>{problem.title}</TableCell>
                  <TableCell>{problem.numSubmissions}</TableCell>
                  <TableCell>{problem.numSolvers}</TableCell>
                  <TableCell>{problem.difficulty}</TableCell>
                </TableRow>
              ))}
            </tbody>
          </ProblemTable>
        </ContentContainer>

        {showScoreboard && (
  <ModalOverlay onClick={() => setShowScoreboard(false)}>
    <ModalContent onClick={e => e.stopPropagation()}>
      <CloseButton onClick={() => setShowScoreboard(false)}>×</CloseButton>
      <h2>Scoreboard</h2>

      {loadingScoreboard ? (
        <p>Loading scoreboard...</p>
      ) : (
        <>
          <div style={{ fontSize: "18px", marginBottom: "20px" }}>
            Your Rank: {userRank} / {scoreboardData.length}
          </div>

          <ScoreboardTable>
            <thead>
              <tr>
                <ScoreboardHeader>Rank</ScoreboardHeader>
                <ScoreboardHeader>User</ScoreboardHeader>
                <ScoreboardHeader>Score</ScoreboardHeader>
              </tr>
            </thead>
            <tbody>
              {pageScoreboardData.map((user, index) => (
                <ScoreboardRow 
                  key={user.id} 
                  highlight={user.id === auth.currentUser?.uid}
                >
                  <ScoreboardCell>{(currentPage - 1) * 100 + index + 1}</ScoreboardCell>
                  <ScoreboardCell>
                    <UserInfoCell>
                      <UserNickname>
                        {user.nickname}
                        {user.id === auth.currentUser?.uid && " (You)"}
                      </UserNickname>
                    </UserInfoCell>
                  </ScoreboardCell>
                  <ScoreboardCell>{user.score}</ScoreboardCell>
                </ScoreboardRow>
              ))}
            </tbody>
          </ScoreboardTable>

          {/* Pagination controls */}
          <div style={{ display: "flex", justifyContent: "center", marginTop: "20px" }}>
            <button 
              disabled={currentPage === 1} 
              onClick={() => handlePageChange(currentPage - 1)}
            >
              Previous
            </button>
            <span style={{ margin: "0 10px" }}>
              Page {currentPage} / {totalPages}
            </span>
            <button 
              disabled={currentPage === totalPages} 
              onClick={() => handlePageChange(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </ModalContent>
  </ModalOverlay>
)}

                          
      </Wrapper>
    </>
  );
}