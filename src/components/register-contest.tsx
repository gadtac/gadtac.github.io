import { useParams, useNavigate } from "react-router-dom";
import styled from "styled-components";
import SideMenu from "./sidemenu";
import { useState, useEffect } from "react";
import { arrayUnion, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { getAuth } from "firebase/auth";
import { getUserDocument } from "../user-document";
import { useLanguage } from "../language";
import { HONOR_PLEDGE, honorPledgeMatches } from "../game/honor-pledge";
import { accountAgeDays, gammaMembershipDays } from "../game/contest-spec";
import { personRef } from "../game/gamma-people";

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
  background-color: rgb(14, 69, 30);
  border-radius: 15px;
  width: 100%;
  max-width: 800px;
  margin-left: auto;
  margin-right: auto;
  text-align: left;
`;

const Agreement = styled.p`
  font-size: 18px;
  line-height: 1.6;
  color: white;
`;

const PledgeBox = styled.label`
  display: grid;
  gap: 8px;
  margin-top: 20px;
  font-size: 15px;
`;

const PledgeInput = styled.input`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #4a6a52;
  border-radius: 8px;
  background: #082012;
  color: #fff;
  font: inherit;
  box-sizing: border-box;
`;

const Phrase = styled.code`
  display: block;
  margin-top: 6px;
  padding: 8px 10px;
  color: #d9f5df;
  background: #0a2a16;
  border-radius: 8px;
  white-space: pre-wrap;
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

const ErrorText = styled.p`
  text-align: center;
  color: #ffb4b4;
`;

export default function RegisterContest() {
  const { contestId } = useParams();
  const { language, t } = useLanguage();
  const [contestName, setContestName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [pledge, setPledge] = useState("");
  const [contestStartDate, setContestStartDate] = useState<Date | null>(null);
  const [contestEndDate, setContestEndDate] = useState<Date | null>(null);
  const [timingMode, setTimingMode] = useState<"fixed" | "personal">("fixed");
  const [gammaId, setGammaId] = useState("");
  const [minAccountAgeDays, setMinAccountAgeDays] = useState(0);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const phrase = HONOR_PLEDGE[language];
  const pledgeOk = honorPledgeMatches(language, pledge);

  useEffect(() => {
    setAgreed(false);
  }, [language]);

  useEffect(() => {
    const fetchContest = async () => {
      if (!contestId) return;
      try {
        const docSnap = await getDoc(doc(db, "contests", contestId));
        if (docSnap.exists()) {
          const data = docSnap.data();
          setContestName(data.name || "Unknown Contest");
          const startDate = data.startDate ? new Date(data.startDate) : data.startedOn?.toDate?.() ?? null;
          const endDate = data.endingAt?.toDate?.() ?? null;
          setContestStartDate(startDate);
          setContestEndDate(endDate || null);
          setTimingMode(data.timingMode === "personal" ? "personal" : "fixed");
          setGammaId(typeof data.gammaId === "string" ? data.gammaId : "");
          const gammaContest = typeof data.gammaId === "string" && data.gammaId;
          setMinAccountAgeDays(
            gammaContest
              ? typeof data.minGammaMembershipDays === "number"
                ? data.minGammaMembershipDays
                : typeof data.minAccountAgeDays === "number"
                  ? data.minAccountAgeDays
                  : 0
              : typeof data.minAccountAgeDays === "number"
                ? data.minAccountAgeDays
                : 0
          );
          const user = getAuth().currentUser;
          const registered = Array.isArray(data.registered) ? data.registered : [];
          const isRegistered =
            !!user && registered.some((entry: { id: string }) => entry.id === user.uid);
          setAlreadyRegistered(isRegistered);
          if (isRegistered && startDate && Date.now() >= startDate.getTime()) {
            navigate(`/contest/${contestId}`);
          }
        } else {
          setContestName("Contest Not Found");
        }
      } catch (loadError) {
        console.error("Error fetching contest:", loadError);
        setContestName("Error Loading Contest");
      }
    };
    void fetchContest();
  }, [contestId]);

  const handleRegister = async () => {
    if (!contestId || !pledgeOk || !agreed) return;
    const now = new Date();
    if (contestEndDate && now >= contestEndDate) {
      setError("This contest has ended.");
      return;
    }
    if (timingMode !== "personal" && contestStartDate && now > contestStartDate) {
      setError("This contest has already started.");
      return;
    }
    const user = getAuth().currentUser;
    if (!user) {
      setError("You must be logged in to register.");
      return;
    }
    try {
      if (gammaId) {
        const memberSnap = await getDoc(personRef(gammaId, user.uid));
        const gammaSnap = await getDoc(doc(db, "gammas", gammaId));
        const isOwner = gammaSnap.data()?.ownerUID === user.uid;
        if (memberSnap.exists() && memberSnap.data().banned === true) {
          setError(t("contests.notInGamma"));
          return;
        }
        if (!memberSnap.exists() && !isOwner) {
          setError(t("contests.notInGamma"));
          return;
        }
        if (minAccountAgeDays > 0 && !isOwner) {
          const age = gammaMembershipDays(memberSnap.data() as Record<string, unknown> | undefined);
          if (age < minAccountAgeDays) {
            setError(t("contests.tooNewGamma", { days: minAccountAgeDays }));
            return;
          }
        }
      } else if (minAccountAgeDays > 0) {
        const profile = await getUserDocument(user.uid);
        const age = accountAgeDays(profile?.data() as Record<string, unknown> | undefined);
        if (age < minAccountAgeDays) {
          setError(t("contests.tooNew", { days: minAccountAgeDays }));
          return;
        }
      }
      const docRef = doc(db, "contests", contestId);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        setError("Contest not found.");
        return;
      }
      const registered = docSnap.data().registered || [];
      if (registered.some((entry: { id: string }) => entry.id === user.uid)) {
        setError("You have already registered for this contest.");
        return;
      }
      await updateDoc(docRef, {
        registered: arrayUnion({ id: user.uid, score: 0 }),
      });
      navigate(gammaId ? `/gammas/${gammaId}` : "/contests");
    } catch (registerError) {
      console.error("Error registering for contest:", registerError);
      setError("An error occurred while registering for the contest.");
    }
  };

  return (
    <>
      <SideMenu />
      <Wrapper>
        <Title>{contestName}</Title>
        <AgreementContainer>
          <Agreement>
            <strong>{t("contests.agreementTitle")}</strong>
            <br />
            <br />
            {t("contests.agreementBody")}
          </Agreement>
          <PledgeBox>
            {t("contests.pledgeHint")}
            <Phrase>{phrase}</Phrase>
            <PledgeInput
              value={pledge}
              onChange={(event) => {
                setPledge(event.target.value);
                if (!honorPledgeMatches(language, event.target.value)) setAgreed(false);
              }}
              placeholder={phrase}
            />
          </PledgeBox>
        </AgreementContainer>
        <CheckboxContainer>
          <input
            type="checkbox"
            id="agree"
            checked={agreed}
            disabled={!pledgeOk}
            onChange={() => setAgreed(!agreed)}
          />
          <label htmlFor="agree"> {t("contests.agree")}</label>
        </CheckboxContainer>
        {alreadyRegistered ? (
          <ErrorText>
            You are registered. The contest opens at{" "}
            {contestStartDate ? contestStartDate.toLocaleString() : "the start time"}.
          </ErrorText>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button
          disabled={!agreed || !pledgeOk || alreadyRegistered}
          onClick={() => void handleRegister()}
        >
          {t("contests.register")}
        </Button>
      </Wrapper>
    </>
  );
}
