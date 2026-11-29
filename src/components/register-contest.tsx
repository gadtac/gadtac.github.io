import { useParams, useNavigate } from "react-router-dom"; // Import useNavigate for redirection
import styled from "styled-components";
import SideMenu from "./sidemenu";
import { useState, useEffect } from "react";
import { doc, getDoc, updateDoc, arrayUnion } from "firebase/firestore";
import { db } from "../firebase";
import { getAuth } from "firebase/auth"; // For getting the user ID

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 20px;
  margin-top: 60px;
  color: white;
`;

const Title = styled.h1`
  font-size: 50px;
  font-weight: bold;
  text-align: center;
`;

const AgreementContainer = styled.div`
  margin-top: 30px;
  padding: 20px;
  background-color: rgb(14, 69, 30); /* Dark Green */
  border-radius: 15px; /* Rounded corners */
  width: 100%; /* Adjust the width as needed */
  max-width: 800px; /* Limit the maximum width */
  margin-left: auto;
  margin-right: auto;
  text-align: left; /* Center-align the content */
`;

const Agreement = styled.p`
  font-size: 18px;
  line-height: 1.6;
  color: white;
`;

const CheckboxContainer = styled.div`
  margin-top: 20px;
  font-size: 16px;
  text-align: center;
`;

const Button = styled.button`
  margin-top: 20px;
  padding: 10px 20px;
  background-color: #4caf50;
  color: white;
  border: none;
  font-size: 18px;
  border-radius: 5px;
  cursor: pointer;
  &:disabled {
    background-color: #888;
    cursor: not-allowed;
  }
  width: 40%;
  margin-left: auto;
  margin-right: auto;
`;

export default function RegisterContest() {
  const { contestId } = useParams();
  const [contestName, setContestName] = useState<string>("");
  const [agreed, setAgreed] = useState(false);
  const [contestStartDate, setContestStartDate] = useState<Date | null>(null);
  const navigate = useNavigate(); // useNavigate hook for redirection

  useEffect(() => {
    const fetchContest = async () => {
      if (!contestId) return;

      try {
        const docRef = doc(db, "contests", contestId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          setContestName(data.name || "Unknown Contest");

          // Check if the contest has a start date and set it
          const startDate = data.startDate ? new Date(data.startDate) : null;
          setContestStartDate(startDate);
        } else {
          setContestName("Contest Not Found");
        }
      } catch (error) {
        console.error("Error fetching contest:", error);
        setContestName("Error Loading Contest");
      }
    };

    fetchContest();
  }, [contestId]);

  const handleRegister = async () => {
    if (!contestId) return;

    // Check if the contest has already started
    if (contestStartDate && new Date() > contestStartDate) {
      alert("Error! : Contest already started");
      return;
    }

    const user = getAuth().currentUser; // Get the current logged-in user
    if (!user) {
      alert("You must be logged in to register.");
      return;
    }

    const userId = user.uid; // User's unique ID

    try {
      const docRef = doc(db, "contests", contestId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        const registered = data.registered || []; // Get the registered array (or empty array if it doesn't exist)

        // Check if the user is already registered
        if (registered.some((entry: { id: string }) => entry.id === userId)) {
          alert("You have already registered for this contest.");
          return;
        }

        // Add the user to the registered array with a value of zero
        await updateDoc(docRef, {
          registered: arrayUnion({ id: userId, score: 0 }), // Add a pair of userId and number: 0 to registered array
        });

        alert("Successfully registered for the contest!");
      } else {
        alert("Contest not found.");
      }
    } catch (error) {
      console.error("Error registering for contest:", error);
      alert("An error occurred while registering for the contest.");
    }
  };

  return (
    <>
    <SideMenu />
    <Wrapper>
      <Title>{contestName}</Title>
      <AgreementContainer>
        <Agreement>
          <strong>Contest Agreement</strong>
          <br />
          <br />
          By participating in this contest, I agree to the following terms:
          <br />
          <br />
          - I will not share or discuss any problems, answers, or solutions during or after the contest with anyone until the contest is officially over.
          <br />
          - I will not use any unauthorized tools or resources, including but not limited to:
          <ul style={{ textAlign: "left", paddingLeft: "20px" }}>
            <li>AI-powered assistants (e.g., ChatGPT, Wolfram Alpha, etc.)</li>
            <li>Online math solvers or problem databases</li>
            <li>Calculators, unless explicitly allowed by the contest rules</li>
            <li>Communication with other participants or external individuals</li>
          </ul>
          - I understand that any form of cheating or plagiarism may result in disqualification.
          <br />
          - I confirm that I am the one solving the problems and not impersonating anyone else.
          <br />
          - I understand that my performance may be recorded for scoring, analytics, or future references.
          <br />
          <br />
          I agree to abide by the rules and maintain the integrity of the contest.
        </Agreement>
      </AgreementContainer>
      <CheckboxContainer>
        <input
          type="checkbox"
          id="agree"
          checked={agreed}
          onChange={() => setAgreed(!agreed)}
        />
        <label htmlFor="agree"> I agree to this agreement</label>
      </CheckboxContainer>
      <Button disabled={!agreed} onClick={handleRegister}>
        Register
      </Button>
    </Wrapper>
    </>
  );
}
