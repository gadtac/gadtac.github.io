import { Link, useNavigate } from "react-router-dom";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import SideMenu from "./sidemenu";

// Define an interface for Challenge
interface Challenge {
  id: string;
  number: number;
  name: string;
  participants: number;
  submissions: number;
  difficulty: string;
}

const difficultyColors: Record<string, string> = {
  "0": "#ffffff",
  "N": "#999999",
  "Z": "#cd7f32",
  "Q": "#c0c0c0",
  "R": "#ffd700",
  "C": "#00ffff",
  "H": "#00ff00",
  "O": "#000000",
  "S": "#800080"
};

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0 20px 40px;
  position: relative;
  margin-top: 60px;
`;

const Menu = styled.div`
  position: fixed;
  top: 80px;
  right: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const MenuItem = styled.div`
  cursor: pointer;
  display: flex;
  align-items: left;
  justify-content: center;
  border: 2px solid white;
  height: 50px;
  width: 50px;
  border-radius: 50%;
  z-index: 1010;
  background-color: #111;

  svg {
    width: 30px;
    fill: white;
  }

  &.log-out {
    border-color: tomato;
    svg {
      fill: tomato;
    }
  }

  &:hover {
    background-color: #444;
  }
`;

const BigIcon = styled.div`
  position: absolute;
  top: 100px;
  left: 50%;
  transform: translateX(-50%);
  width: 200px;
  height: 200px;
  overflow: hidden;
  opacity: 0.05;
  z-index: 0;
  pointer-events: none;

  svg {
    width: 100%;
    height: 100%;
  }
`;

const Quote = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  top: 300px;
  padding: 1rem;
  left: 50%; 
  font-size: 24px;
`;

const ChallengeTable = styled.table`
  width: 100%;
  margin-top: 30px;
  border-collapse: collapse;
  background-color: #1a1a1a;
`;

const Th = styled.th`
  padding: 10px;
  border-bottom: 1px solid #444;
  color: white;
  text-align: left;
`;

const Td = styled.td<{ $color?: string }>`
  padding: 10px;
  border-bottom: 1px solid #333;
  color: ${({ $color }) => $color || "white"};
  text-align: left;
  cursor: ${({ $color }) => ($color ? "pointer" : "default")};

  &:hover {
    text-decoration: ${({ $color }) => ($color ? "underline" : "none")};
  }
`;

const CreateButton = styled.button`
  background-color: purple;
  color: white;
  border: none;
  border-radius: 15px;
  padding: 10px 20px;
  font-size: 14px;
  font-weight: bold;
  cursor: pointer;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  transition: background-color 0.3s ease;

  &:hover {
    background-color: rgb(173, 0, 231);
  }
`;

export default function Challenges() {
  const navigate = useNavigate();
  const [randomQuote, setRandomQuote] = useState("");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const user = auth.currentUser;
  const [coinCount, setCoinCount] = useState<number | null>(null);

  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;

      try {
        const usersQuery = query(collection(db, "users"), where("id", "==", auth.currentUser?.uid));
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

  useEffect(() => {
    const quotes = [
      "The important thing is not to stop questioning. – Einstein",
      "Imagination is more important than knowledge. – Einstein",
      "The beauty of a flower is not in its color, but in its symmetry. – Euclid",
      "Mathematics is the poetry of logical ideas. – Einstein",
      "Science is a way of thinking more than a body of knowledge. – Sagan",
      "If you can't explain it simply, you don't understand it well enough. – Einstein"
    ];
    setRandomQuote(quotes[Math.floor(Math.random() * quotes.length)]);
  }, []);

  useEffect(() => {
    const fetchChallenges = async () => {
      const q = collection(db, "challenges");
      const querySnapshot = await getDocs(q);
      const list: Challenge[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          number: data.number,
          name: data.name,
          participants: data.participants.length || 0,
          submissions: data.submissions || 0,
          difficulty: data.difficulty || "0"
        });
      });
      list.sort((a, b) => a.number - b.number);
      setChallenges(list);
    };

    fetchChallenges();
  }, []);

  async function onLogOut() {
    try {
      await auth.signOut();
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  }

  return (
    <Wrapper>
      <BigIcon>
        <svg width="200" height="200" viewBox="0 0 1024 1024" className="icon" version="1.1" xmlns="http://www.w3.org/2000/svg">
          <path d="M602.587685 727.095869c7.981294-58.263445 57.465316-115.728761 73.427903-131.691348 94.977397-91.784879 97.371785-242.631333 5.586906-337.60873s-243.429462-97.371785-338.406859-5.586906-97.371785 243.429462-5.586905 338.406859l5.586905 5.586906c15.962588 15.164458 65.44661 72.629774 73.427904 131.691348 1.596259 17.558846 3.192518 35.117693 2.394388 51.87841h180.377241c0.798129-17.558846 1.596259-35.117693 3.192517-52.676539z" fill="#FFECBA" />
          <path d="M600.193297 795.734996H419.017927c-3.990647 0-7.981294-1.596259-11.173812-4.788776-3.192518-3.192518-4.788776-7.183164-4.788776-11.173812 0-16.760717-0.798129-33.521434-2.394388-50.282151-7.183164-51.87841-51.87841-105.353079-68.639127-122.113796l-5.586906-5.586905c-47.887763-48.685892-73.427903-113.334373-71.831644-181.9735s28.732658-131.691348 77.41855-179.579111 113.334373-73.427903 181.973499-71.831645c67.840998 0.798129 131.691348 28.732658 179.579112 77.41855s73.427903 113.334373 71.831645 181.9735c-0.798129 67.840998-28.732658 131.691348-77.418551 179.579111-15.962588 15.164458-61.455963 69.437256-68.639127 122.113796-1.596259 16.760717-3.192518 33.521434-2.394388 50.282151 0 3.990647-1.596259 7.981294-4.788776 11.173812-3.990647 3.192518-7.981294 4.788776-11.971941 4.788776z m-165.212783-31.925175h149.250195c0-12.77007 1.596259-25.54014 2.394388-38.310211 10.375682-74.226033 77.41855-139.672642 78.21668-140.470771 43.098987-41.502728 67.042868-97.371785 67.840998-157.231489 0.798129-59.859704-21.549493-116.52689-63.052222-158.827748-41.502728-43.098987-97.371785-67.042868-157.231488-67.840997C453.33749 199.532346 396.670304 221.879969 354.369447 263.382697c-43.098987 41.502728-67.042868 97.371785-67.840998 157.231489-0.798129 59.859704 21.549493 116.52689 63.052221 158.827747l4.788777 4.788776c0.798129 0.798129 67.840998 67.042868 78.216679 140.470772 1.596259 13.5682 2.394388 26.33827 2.394388 39.10834z" fill="" />
          <path d="M418.219797 902.684334c-2.394388 53.474669 37.512081 99.766173 91.78488 105.353078 53.474669-4.788776 94.179267-51.080281 91.784879-105.353078 0-39.906469-1.596259-85.399844-1.596259-123.710055H419.017927c0.798129 38.31021-0.798129 83.803585-0.79813 123.710055z" fill="#B2DAF6" />
          <path d="M510.004677 1024h-1.596259c-62.254092-5.586906-108.545596-59.061574-106.151208-121.315666 0-18.356976 0-37.512081 0.798129-55.869057 0-22.347623 0.798129-46.291504 0.798129-67.042869 0-3.990647 1.596259-7.981294 4.788777-11.173811 3.192518-3.192518 7.183164-4.788776 11.173811-4.788776h181.17537c3.990647 0 7.981294 1.596259 11.173812 4.788776 3.192518 3.192518 4.788776 7.183164 4.788776 11.173811 0 19.953235 0 43.098987 0.798129 65.44661 0 19.155105 0.798129 39.10834 0.79813 57.465316 2.394388 62.254092-43.897116 115.728761-106.949338 121.315666h-1.596258z m-75.024163-228.265004c0 16.760717 0 34.319564-0.798129 51.080281 0 19.155105-0.798129 38.31021-0.798129 55.869057v0.798129c-1.596259 44.695246 31.127046 83.005456 75.822291 88.592362 44.695246-4.788776 78.21668-43.098987 75.822292-88.592362 0-19.155105 0-38.31021-0.79813-57.465316 0-16.760717-0.798129-34.319564-0.798129-50.282151H434.980514zM418.219797 902.684334z" fill="" />
          <path d="M633.714731 795.734996H378.313328c-8.779423 0-15.962588-7.183164-15.962588-15.962588s7.183164-15.962588 15.962588-15.962587h255.401403c8.779423 0 15.962588 7.183164 15.962588 15.962587s-7.183164 15.962588-15.962588 15.962588zM601.789556 861.181606H418.219797c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962588h183.569759c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588zM601.789556 919.445051H418.219797c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962588h183.569759c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588z" fill="" />
          <path d="M478.877631 795.734996c-8.779423 0-15.962588-7.183164-15.962588-15.962588 0-1.596259-2.394388-144.461419-2.394388-209.109898h-3.990647c-19.953235 0-34.319564-5.586906-43.897116-15.962588-8.779423-8.779423-12.77007-21.549493-11.971941-36.713952 0.798129-12.77007 7.183164-41.502728 50.282151-41.502728 12.77007 0 23.145752 3.192518 29.530787 10.375682 11.971941 11.971941 11.971941 29.530787 11.173812 50.282152v0.798129h31.925175V526.765394c0-31.925175 18.356976-49.484022 51.080281-49.484022 13.5682 0 24.742011 5.586906 32.723304 15.164458 6.385035 7.981294 10.375682 19.155105 10.375682 30.328917 0 23.943882-15.962588 48.685892-44.695245 48.685892h-17.558847v208.311769c0 8.779423-7.183164 15.962588-15.962587 15.962588s-15.962588-7.183164-15.962588-15.962588V571.460639h-31.925175c0.798129 63.850351 2.394388 206.715511 2.394388 208.311769 0.798129 8.779423-5.586906 15.962588-15.164458 15.962588z m77.41855-256.199532h17.558846c10.375682 0 12.77007-11.971941 12.77007-16.760717 0-3.990647-0.798129-7.981294-3.192517-10.375682-0.798129-1.596259-3.192518-3.192518-7.981294-3.192518-16.760717 0-19.155105 3.990647-19.155105 17.558847v12.77007z m-105.353079-30.328917c-17.558846 0-17.558846 5.586906-18.356976 11.971941 0 5.586906 0.798129 10.375682 3.192518 12.77007 3.192518 3.192518 11.173811 5.586906 20.751364 5.586906h3.990647v-0.79813c0-10.375682 0-25.54014-2.394388-27.934528-0.798129-0.798129-2.394388-1.596259-7.183165-1.596259zM332.819953 435.778644c-8.779423 0-15.962588-7.183164-15.962587-15.962588C316.857366 320.848012 398.266563 239.438815 498.032736 239.438815c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588c-82.207327 0-149.250195 67.042868-149.250195 148.452065 0 8.779423-7.183164 15.962588-15.962588 15.962588zM153.240842 444.558067H98.968044c-8.779423 0-15.962588-7.183164-15.962588-15.962588s7.183164-15.962588 15.962588-15.962587h54.272798c8.779423 0 15.962588 7.183164 15.962587 15.962587s-7.183164 15.962588-15.962587 15.962588zM925.031956 444.558067h-54.272798c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962587h54.272798c8.779423 0 15.962588 7.183164 15.962588 15.962587s-7.183164 15.962588-15.962588 15.962588zM512.399065 85.399844c-8.779423 0-15.962588-7.183164-15.962588-15.962588V15.962588c0-8.779423 7.183164-15.962588 15.962588-15.962588s15.962588 7.183164 15.962587 15.962588v54.272798c0 8.779423-7.183164 15.164458-15.962587 15.164458z" fill="" />
          <path d="M234.650039 205.119252c-3.990647 0-7.981294-1.596259-11.173811-4.788777l-38.310211-38.31021c-6.385035-6.385035-6.385035-15.962588 0-22.347623 6.385035-6.385035 15.962588-6.385035 22.347623 0l38.31021 38.310211c6.385035 6.385035 6.385035 15.962588 0 22.347622-3.192518 3.192518-7.183164 4.788776-11.173811 4.788777z" fill="" />
          <path d="M781.368667 205.119252c-3.990647 0-7.981294-1.596259-11.173811-4.788777-6.385035-6.385035-6.385035-15.962588 0-22.347622l38.31021-38.310211c6.385035-6.385035 15.962588-6.385035 22.347623 0s6.385035 15.962588 0 22.347623l-38.31021 38.31021c-3.192518 3.192518-7.183164 4.788776-11.173812 4.788777z" fill="" />
        </svg>
      </BigIcon>
      <Quote>{randomQuote}</Quote>

      <SideMenu coinCount={coinCount} />
      <Menu>
        <Link to="/profile">
          <MenuItem>
            <svg fill="currentColor" viewBox="0 0 20 20">
              <path d="M10 8a3 3 0 100-6 3 3 0 000 6zM3.465 14.493a1.23 1.23 0 00.41 1.412A9.957 9.957 0 0010 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 00-13.074.003z" />
            </svg>
          </MenuItem>
        </Link>
        <Link to="/bonfire">
          <MenuItem>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              className="size-6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z"
              />
            </svg>
          </MenuItem>
        </Link>
        <MenuItem className="log-out" onClick={onLogOut}>
          <svg fill="currentColor" viewBox="0 0 20 20">
            <path
              clipRule="evenodd"
              fillRule="evenodd"
              d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
            />
            <path
              clipRule="evenodd"
              fillRule="evenodd"
              d="M19 10a.75.75 0 00-.75-.75H8.704l1.048-.943a.75.75 0 10-1.004-1.114l-2.5 2.25a.75.75 0 000 1.114l2.5 2.25a.75.75 0 101.004-1.114l-1.048-.943h9.546A.75.75 0 0019 10z"
            />
          </svg>
        </MenuItem>
      </Menu>

      {/* Challenges Table */}
      <ChallengeTable>
        <thead>
          <tr>
            <Th>#</Th>
            <Th>Name</Th>
            <Th>Participants</Th>
            <Th>Submissions</Th>
            <Th>Difficulty</Th>
          </tr>
        </thead>
        <tbody>
          {challenges.map((challenge) => (
            <tr key={challenge.id}>
              <Td
                $color={difficultyColors[challenge.difficulty]}
                onClick={() => navigate(`/challenge/${challenge.number}`)}
              >
                {challenge.number}
              </Td>
              <Td
                $color={difficultyColors[challenge.difficulty]}
                onClick={() => navigate(`/challenge/${challenge.number}`)}
              >
                {challenge.name}
              </Td>
              <Td style={{ color: difficultyColors[challenge.difficulty] }}>{challenge.participants}</Td>
              <Td style={{ color: difficultyColors[challenge.difficulty] }}>{challenge.submissions}</Td>
              <Td style={{ color: difficultyColors[challenge.difficulty] }}>
                {challenge.difficulty}
              </Td>
            </tr>
          ))}
        </tbody>
      </ChallengeTable>
    </Wrapper>
  );
}