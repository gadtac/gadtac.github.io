import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { useState, useEffect } from "react";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db, auth } from "../firebase";
import SideMenu from "./sidemenu";
import { useLanguage } from "../language";
const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 20px;
  margin-top: 60px;
  color: white;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  margin-top: 20px;
`;

const TableHeader = styled.th`
  border: 1px solid #444;
  padding: 10px;
  background-color: #333;
  color: white;
  text-align: left;
`;

const TableRow = styled.tr`
  &:nth-child(even) {
    background-color: #222;
  }
`;

const TableCell = styled.td`
  border: 1px solid #444;
  padding: 10px;
  text-align: left;
`;

const RegisterButton = styled.button`
  background-color: red;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;

  &:hover {
    background-color: darkred;
  }
`;

const EnterButton = styled.button`
  background-color: green;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;

  &:hover {
    background-color: darkgreen;
  }
`;

export default function Contests() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [coinCount, setCoinCount] = useState<number | null>(null);
  const user = auth.currentUser;
  const userId = user ? user.uid : null;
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
  const [contests, setContests] = useState<{ upcoming: Contest[]; previous: Contest[] }>({
    upcoming: [],
    previous: []
  });
  
  // Replace with your userId fetching logic
  

  useEffect(() => {
    if (!userId) {
      navigate("/login");
    }
  }, [userId]);

  interface Contest {
    id: string;
    name: string;
    host: string;
    startedOn: string;
    endingAt: string;
    problemReviewers: string[];
    problemWriters: string[];
    startTimestamp: Date;
    endTimestamp: Date;
    timingMode: "fixed" | "personal";
    registered: { id: string; score: number }[];
  }
  


  useEffect(() => {
  const fetchContests = async () => {
    try {
      console.log("Fetching contests...");

      const contestsRef = collection(db, "contests");
      const querySnapshot = await getDocs(contestsRef);

      console.log("Contest document count:", querySnapshot.size);

      const allContests: Contest[] = querySnapshot.docs.flatMap((contestDoc) => {
        const data = contestDoc.data();

        console.log("Contest:", contestDoc.id, data);

        const startedDate =
          data.startedOn?.toDate?.() ?? new Date();

        const endingDate =
          data.endingAt?.toDate?.() ?? new Date();

        if (data.gammaId) return [];

        return [{
          id: contestDoc.id,
          name: data.name || "Unknown",
          host: data.host || "N/A",

          startedOn: data.startedOn?.toDate
            ? data.startedOn
                .toDate()
                .toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                })
            : "Unknown",

          endingAt: data.endingAt?.toDate
            ? data.endingAt
                .toDate()
                .toLocaleString("ko-KR", {
                  timeZone: "Asia/Seoul",
                })
            : "Unknown",

          problemReviewers: Array.isArray(data.problemReviewers)
            ? data.problemReviewers
            : [],

          problemWriters: Array.isArray(data.problemWriters)
            ? data.problemWriters
            : [],

          startTimestamp: startedDate,
          endTimestamp: endingDate,
          timingMode: data.timingMode === "personal" ? "personal" : "fixed",

          registered: Array.isArray(data.registered)
            ? data.registered
            : [],
        }];
      });

      const now = new Date();

      const upcomingContests = allContests.filter(
        (contest) => now < contest.startTimestamp
      );

      const previousContests = allContests.filter(
        (contest) => now >= contest.startTimestamp
      );

      console.log("All contests:", allContests);
      console.log("Upcoming:", upcomingContests);
      console.log("Previous:", previousContests);

      setContests({
        upcoming: upcomingContests,
        previous: previousContests,
      });
    } catch (error) {
      console.error("Error fetching contests:", error);
    }
  };

  fetchContests();
}, []);
  
  

  const handleRegister = (contestId: string) => {
    navigate(`/register-contest/${contestId}`);
  };

  const handleEnter = async (contestId: string) => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        const contestRef = doc(db, "contests", contestId);
        const snapshot = await getDoc(contestRef);
        const data = snapshot.data();
        if (data?.timingMode === "personal") {
          const sessions = data.sessions && typeof data.sessions === "object" ? data.sessions : {};
          if (!sessions[uid]) {
            await updateDoc(contestRef, { [`sessions.${uid}`]: serverTimestamp() });
          }
        }
      } catch (error) {
        console.error("Error starting personal contest session:", error);
      }
    }
    navigate(`/contest/${contestId}`);
  };

  return (
    <Wrapper>
    <SideMenu coinCount={coinCount} />
  <h1 style={{ fontSize: "35px", fontWeight: "bold" }}>{t("contests.upcoming")}</h1> <br></br> <br></br>
  {contests.upcoming.length > 0 ? (
    <Table>
      <thead>
        <tr>
          <TableHeader>{t("contests.name")}</TableHeader>
          <TableHeader>{t("contests.host")}</TableHeader>
          <TableHeader>{t("contests.start")}</TableHeader>
          <TableHeader>{t("contests.end")}</TableHeader>
          <TableHeader>{t("contests.reviewers")}</TableHeader>
          <TableHeader>{t("contests.writers")}</TableHeader>
          <TableHeader>{t("contests.action")}</TableHeader>
        </tr>
      </thead>
      <tbody>
        {contests.upcoming.map((contest) => {
  const hasStarted = new Date() >= contest.startTimestamp; // Check if contest has started
  const isRegistered = contest.registered.some(entry => entry.id === userId); // Check if the user is registered for the contest

  return (
    <TableRow key={contest.id}>
      <TableCell>{contest.name}</TableCell>
      <TableCell>{contest.host}</TableCell>
      <TableCell>{contest.startedOn}</TableCell>
      <TableCell>{contest.endingAt}</TableCell>
      <TableCell>{contest.problemReviewers.join(", ") || "None"}</TableCell>
      <TableCell>{contest.problemWriters.join(", ") || "None"}</TableCell>
      <TableCell>
        {!hasStarted ? (
          <RegisterButton onClick={() => handleRegister(contest.id)}>{t("contests.register")}</RegisterButton>
        ) : isRegistered ? (
          <EnterButton onClick={() => handleEnter(contest.id)}>{t("contests.enter")}</EnterButton>
        ) : (
          "Registration Closed"
        )}
      </TableCell>
    </TableRow>
  );
})}

      </tbody>
    </Table>
  ) : (
    <p>< br></br> <br></br>{t("contests.noneUpcoming")}</p>
  )}

  <h1 style={{ fontSize: "35px", fontWeight: "bold", marginTop: "40px" }}>{t("contests.previous")}</h1>
  {contests.previous.length > 0 ? (
  <Table>
    <thead>
      <tr>
        <TableHeader>{t("contests.name")}</TableHeader>
        <TableHeader>{t("contests.host")}</TableHeader>
        <TableHeader>{t("contests.start")}</TableHeader>
        <TableHeader>{t("contests.end")}</TableHeader>
        <TableHeader>{t("contests.reviewers")}</TableHeader>
        <TableHeader>{t("contests.writers")}</TableHeader>
        <TableHeader>{t("contests.action")}</TableHeader>
      </tr>
    </thead>
    <tbody>
      {contests.previous.map((contest) => {
        const isRegistered = contest.registered.some(entry => entry.id === userId);
        const stillOpen = new Date() < contest.endTimestamp;
        const canJoinPersonal = contest.timingMode === "personal" && stillOpen;

        return (
          <TableRow
            key={contest.id}
            style={{ backgroundColor: isRegistered ? '#3e3e6e' : 'transparent' }}
          >
            <TableCell>{contest.name}</TableCell>
            <TableCell>{contest.host}</TableCell>
            <TableCell>{contest.startedOn}</TableCell>
            <TableCell>{contest.endingAt}</TableCell>
            <TableCell>{contest.problemReviewers.join(", ") || "None"}</TableCell>
            <TableCell>{contest.problemWriters.join(", ") || "None"}</TableCell>
            <TableCell>
              {canJoinPersonal && !isRegistered ? (
                <RegisterButton onClick={() => handleRegister(contest.id)}>{t("contests.register")}</RegisterButton>
              ) : isRegistered ? (
                <EnterButton onClick={() => handleEnter(contest.id)}>
                  {stillOpen ? t("contests.enter") : t("contests.viewResults")}
                </EnterButton>
              ) : (
                ""
              )}
            </TableCell>
          </TableRow>
        );
      })}
    </tbody>
  </Table>
) : (
  <p>{t("contests.nonePrevious")}</p>
)}

</Wrapper>

  );
}
