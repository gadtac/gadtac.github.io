import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { getUserDocument } from "../user-document";
import SideMenu from "./sidemenu";

type ContestProblem = {
  id: string;
  title: string;
  difficulty: string;
  score: number;
  penalty: number;
  assignedToActiveContest: boolean;
};

const Page = styled.main`
  width: min(980px, calc(100% - 32px));
  margin: 92px auto 40px;
  color: #e8edf2;
`;

const Panel = styled.section`
  padding: 26px;
  background: #151b22;
  border: 1px solid #2d3742;
  border-radius: 12px;
`;

const Heading = styled.h1`
  margin: 0 0 8px;
  color: #fff;
  font-size: 28px;
`;

const Description = styled.p`
  margin: 0 0 22px;
  color: #aeb7c2;
  line-height: 1.5;
`;

const Form = styled.form`
  display: grid;
  gap: 16px;
`;

const FieldsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;

  @media (max-width: 650px) {
    grid-template-columns: 1fr;
  }
`;

const FieldLabel = styled.label`
  display: grid;
  gap: 6px;
  color: #d7dce1;
  font-size: 14px;
  font-weight: 600;
`;

const FieldGroup = styled.div`
  display: grid;
  gap: 6px;
  color: #d7dce1;
  font-size: 14px;
  font-weight: 600;
`;

const Field = styled.input`
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  color: #fff;
  background: #0e141b;
  border: 1px solid #46525f;
  border-radius: 6px;
  font: inherit;
`;

const ProblemPicker = styled.div`
  display: grid;
  gap: 8px;
  max-height: 360px;
  overflow: auto;
  padding: 10px;
  background: #0e141b;
  border: 1px solid #46525f;
  border-radius: 8px;
`;

const ProblemRow = styled.div<{ $disabled: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 100px 100px;
  align-items: center;
  gap: 10px;
  padding: 10px;
  color: ${({ $disabled }) => ($disabled ? "#808890" : "#e8edf2")};
  background: #171d24;
  border: 1px solid #303943;
  border-radius: 6px;

  @media (max-width: 650px) {
    grid-template-columns: minmax(0, 1fr) 82px 82px;
    gap: 6px;
    padding: 8px;
  }
`;

const ProblemLabel = styled.label`
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 9px;
  cursor: pointer;
`;

const ProblemName = styled.span`
  overflow-wrap: anywhere;
`;

const NumberField = styled(Field)`
  padding: 8px;
`;

const Status = styled.p<{ $error?: boolean }>`
  margin: 0;
  color: ${({ $error }) => ($error ? "#ff9696" : "#9ed5aa")};
  line-height: 1.5;
`;

const PrimaryButton = styled.button`
  justify-self: start;
  min-height: 42px;
  padding: 0 16px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 8px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: #456985;
  }

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
`;

const BackLink = styled(Link)`
  display: inline-block;
  margin-top: 20px;
  color: #9dc5e8;
`;

function parseNames(value: string) {
  return [...new Set(value.split(/[,\n;]/).map((name) => name.trim()).filter(Boolean))];
}

export default function AdminContests() {
  const [adminState, setAdminState] = useState<"checking" | "allowed" | "denied">("checking");
  const [hostName, setHostName] = useState("");
  const [localProblems, setLocalProblems] = useState<ContestProblem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reviewers, setReviewers] = useState("");
  const [writers, setWriters] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        if (active) setAdminState("denied");
        return;
      }

      try {
        const userDocument = await getUserDocument(user.uid);
        const userData = userDocument?.data();
        if (!active) return;
        const isAdmin = userData?.isAdmin === true || userData?.nickname === "goto";
        setAdminState(isAdmin ? "allowed" : "denied");
        if (isAdmin) {
          setHostName(
            typeof userData?.nickname === "string" && userData.nickname.trim()
              ? userData.nickname.trim()
              : user.displayName || "GADTAC Admin"
          );
        }
      } catch (error) {
        console.error("Error checking contest admin access:", error);
        if (active) {
          setAdminState("denied");
          setStatus(error instanceof Error ? error.message : "Could not verify admin access.");
          setStatusIsError(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (adminState !== "allowed") return;
    let active = true;

    const loadProblems = async () => {
      setStatus("");
      try {
        const [problemsSnapshot, contestsSnapshot] = await Promise.all([
          getDocs(collection(db, "localProblems")),
          getDocs(collection(db, "contests")),
        ]);
        if (!active) return;

        const contestEndTimes = new Map<string, number>();
        contestsSnapshot.docs.forEach((contestDoc) => {
          const endingAt = contestDoc.data().endingAt;
          if (endingAt instanceof Timestamp) {
            contestEndTimes.set(contestDoc.id, endingAt.toMillis());
          }
        });

        const problems = problemsSnapshot.docs.flatMap((problemDoc) => {
          const data = problemDoc.data();
          if (typeof data.title !== "string") return [];
          const assignedContest =
            typeof data.contest === "string" && data.contest ? data.contest : null;
          const contestEnd = assignedContest ? contestEndTimes.get(assignedContest) : undefined;
          return [{
            id: problemDoc.id,
            title: data.title,
            difficulty:
              typeof data.difficulty === "string" || typeof data.difficulty === "number"
                ? String(data.difficulty)
                : "Custom",
            score: typeof data.score === "number" && data.score > 0 ? data.score : 100,
            penalty: typeof data.penalty === "number" && data.penalty >= 0 ? data.penalty : 0,
            assignedToActiveContest:
              assignedContest !== null && (contestEnd === undefined || contestEnd > Date.now()),
          }];
        }).sort((left, right) => left.title.localeCompare(right.title));

        setLocalProblems(problems);
      } catch (error) {
        console.error("Error loading local problems for contest:", error);
        if (active) {
          setStatus(error instanceof Error ? error.message : "Could not load local problems.");
          setStatusIsError(true);
        }
      }
    };

    void loadProblems();
    return () => {
      active = false;
    };
  }, [adminState]);

  const toggleProblem = (problem: ContestProblem) => {
    if (problem.assignedToActiveContest) return;
    setSelectedIds((current) =>
      current.includes(problem.id)
        ? current.filter((id) => id !== problem.id)
        : current.length < 400
          ? [...current, problem.id]
          : current
    );
  };

  const updateProblemValue = (problemId: string, field: "score" | "penalty", value: number) => {
    setLocalProblems((current) =>
      current.map((problem) => problem.id === problemId ? { ...problem, [field]: value } : problem)
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (adminState !== "allowed" || !user || saving) return;
    if (!name.trim()) {
      setStatus("Enter a contest name.");
      setStatusIsError(true);
      return;
    }

    const startDate = new Date(startsAt);
    const endDate = new Date(endsAt);
    if (!startsAt || !endsAt || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setStatus("Choose a valid start and end date.");
      setStatusIsError(true);
      return;
    }
    if (startDate.getTime() <= Date.now() || endDate <= startDate) {
      setStatus("The start time must be in the future and the end time must be after it.");
      setStatusIsError(true);
      return;
    }
    if (selectedIds.length === 0) {
      setStatus("Select at least one local problem.");
      setStatusIsError(true);
      return;
    }

    const selectedProblems = localProblems.filter((problem) => selectedIds.includes(problem.id));
    if (selectedProblems.some((problem) => problem.assignedToActiveContest)) {
      setStatus("Remove problems assigned to an active contest before hosting this one.");
      setStatusIsError(true);
      return;
    }
    if (selectedProblems.some((problem) =>
      !Number.isFinite(problem.score)
      || problem.score <= 0
      || !Number.isFinite(problem.penalty)
      || problem.penalty < 0
    )) {
      setStatus("Each selected problem needs positive points and a non-negative penalty.");
      setStatusIsError(true);
      return;
    }

    setSaving(true);
    setStatus("");
    setStatusIsError(false);
    try {
      const contestRef = doc(collection(db, "contests"));
      const batch = writeBatch(db);
      batch.set(contestRef, {
        name: name.trim(),
        host: hostName.trim() || "GADTAC Admin",
        startedOn: Timestamp.fromDate(startDate),
        endingAt: Timestamp.fromDate(endDate),
        startDate: startDate.toISOString(),
        problemReviewers: parseNames(reviewers),
        problemWriters: parseNames(writers),
        problems: selectedProblems.map((problem) => problem.id),
        scores: selectedProblems.map((problem) => problem.difficulty),
        registered: [],
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      selectedProblems.forEach((problem) => {
        batch.update(doc(db, "localProblems", problem.id), {
          contest: contestRef.id,
          score: problem.score,
          penalty: problem.penalty,
        });
      });

      await batch.commit();
      setStatus("Contest hosted successfully. It is now listed on the contests page.");
      setStatusIsError(false);
      setName("");
      setStartsAt("");
      setEndsAt("");
      setReviewers("");
      setWriters("");
      setSelectedIds([]);
    } catch (error) {
      console.error("Error hosting contest:", error);
      setStatus(error instanceof Error ? error.message : "Could not host the contest.");
      setStatusIsError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Panel>
          <Heading>Host a contest</Heading>
          {adminState === "checking" ? (
            <Description>Checking administrator access...</Description>
          ) : adminState === "denied" ? (
            <>
              <Description>You do not have administrator access.</Description>
              {status && <Status $error>{status}</Status>}
            </>
          ) : (
            <>
              <Description>
                Set the schedule, contest staff, and local problems. Problems already assigned to an active contest cannot be selected.
              </Description>
              <Form onSubmit={handleSubmit}>
                <FieldLabel>
                  Contest name
                  <Field
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    required
                  />
                </FieldLabel>

                <FieldsGrid>
                  <FieldLabel>
                    Starts
                    <Field
                      type="datetime-local"
                      value={startsAt}
                      onChange={(event) => setStartsAt(event.target.value)}
                      required
                    />
                  </FieldLabel>
                  <FieldLabel>
                    Ends
                    <Field
                      type="datetime-local"
                      value={endsAt}
                      onChange={(event) => setEndsAt(event.target.value)}
                      required
                    />
                  </FieldLabel>
                  <FieldLabel>
                    Problem reviewers
                    <Field
                      value={reviewers}
                      onChange={(event) => setReviewers(event.target.value)}
                      placeholder="Separate names with commas"
                    />
                  </FieldLabel>
                  <FieldLabel>
                    Problem writers
                    <Field
                      value={writers}
                      onChange={(event) => setWriters(event.target.value)}
                      placeholder="Separate names with commas"
                    />
                  </FieldLabel>
                </FieldsGrid>

                <FieldGroup>
                  Problems ({selectedIds.length} selected)
                  <ProblemPicker>
                    {localProblems.map((problem) => {
                      const selected = selectedIds.includes(problem.id);
                      const disabled = problem.assignedToActiveContest;
                      return (
                        <ProblemRow key={problem.id} $disabled={disabled}>
                          <ProblemLabel>
                            <input
                              type="checkbox"
                              checked={selected}
                              disabled={disabled}
                              onChange={() => toggleProblem(problem)}
                            />
                            <ProblemName>
                              {problem.title}
                              <br />
                              <small>
                                {disabled ? "Assigned to an active contest" : `Difficulty: ${problem.difficulty}`}
                              </small>
                            </ProblemName>
                          </ProblemLabel>
                          <NumberField
                            type="number"
                            aria-label={`${problem.title} points`}
                            title="Points for a correct answer"
                            min="1"
                            step="1"
                            value={problem.score}
                            disabled={!selected || disabled}
                            onChange={(event) =>
                              updateProblemValue(problem.id, "score", Number(event.target.value))
                            }
                          />
                          <NumberField
                            type="number"
                            aria-label={`${problem.title} penalty`}
                            title="Penalty for an incorrect answer"
                            min="0"
                            step="1"
                            value={problem.penalty}
                            disabled={!selected || disabled}
                            onChange={(event) =>
                              updateProblemValue(problem.id, "penalty", Number(event.target.value))
                            }
                          />
                        </ProblemRow>
                      );
                    })}
                    {localProblems.length === 0 && <Description>No local problems are available.</Description>}
                  </ProblemPicker>
                </FieldGroup>

                {status && <Status $error={statusIsError} role="status">{status}</Status>}
                <PrimaryButton type="submit" disabled={saving || localProblems.length === 0}>
                  {saving ? "Hosting..." : "Host contest"}
                </PrimaryButton>
              </Form>
            </>
          )}
          <BackLink to="/admin">Back to Admin Panel</BackLink>
        </Panel>
      </Page>
    </>
  );
}
