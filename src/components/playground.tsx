import { Link, useNavigate } from "react-router-dom";
import styled from "styled-components";
import { auth, db } from "../firebase";
import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import SideMenu from "./sidemenu";
import { DIFFICULTY_COLORS, displayDifficulty } from "../game/difficulty";
import { normalizeProblemTags } from "../game/problem-tags";
import { subtaskListOf } from "../game/answer-kind";
import { ResultPager } from "./result-pager";
import { SubtaskBadge } from "./problem-board";
import { useLanguage } from "../language";
// Define an interface for Problem
interface Problem {
  id: string;
  number: number;
  name: string;
  path: string;
  isChallenge: boolean;
  solvers: number;
  submissions: number;
  difficulty: string;
  tags: string[];
  hasSubtasks: boolean;
}

const difficultyColors = DIFFICULTY_COLORS;

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0 20px 40px;
  position: relative;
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
  width: 100%;
  margin-top: 120px;
  padding: 1rem;
  font-size: 24px;
`;

const ProblemTable = styled.table`
  width: min(100%, 1120px);
  margin: 18px auto 0;
  border-collapse: collapse;
  background-color: #1a1a1a;
`;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  width: min(100%, 840px);
  margin: 24px auto 0;
  position: relative;
  z-index: 2;

  @media (max-width: 600px) {
    gap: 8px;
  }
`;

const ProblemNameSearchInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 11px 13px;
  color: #fff;
  background: #151515;
  border: 1px solid #454545;
  border-radius: 8px;
 
  font: inherit;
`;

const FilterAnchor = styled.div`
  position: relative;
`;

const FilterButton = styled.button`
  min-height: 42px;
  padding: 0 14px;
  color: #e8edf2;
  background: #242a30;
  border: 1px solid #4a5661;
  border-radius: 8px;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    background: #303943;
  }
`;

const MakeProblemSetButton = styled.button`
  min-height: 42px;
  padding: 0 14px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 8px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    background: #456985;
  }
`;

const FilterPopup = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 5;
  width: min(360px, calc(100vw - 32px));
  max-height: min(70vh, 520px);
  overflow-y: auto;
  padding: 12px;
  background: #171b20;
  border: 1px solid #39434c;
  border-radius: 10px;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
`;

const FilterSection = styled.section`
  & + & {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid #343c44;
  }
`;

const FilterSectionHeading = styled.h3`
  margin: 0 0 10px;
  color: #e8edf2;
  font-size: 14px;
`;

const DifficultyChoices = styled.div`
  display: grid;
  grid-template-columns: repeat(5, 38px);
  gap: 8px;
`;

const DifficultyCircle = styled.button<{ $color: string; $active: boolean }>`
  width: 38px;
  height: 38px;
  padding: 0;
  display: grid;
  place-items: center;
  color: ${({ $active }) => ($active ? "#111" : "#c5cbd1")};
  background: ${({ $active, $color }) => ($active ? $color : "#282d32")};
  border: 1px solid ${({ $active, $color }) => ($active ? $color : "#505961")};
  border-radius: 50%;
  font-weight: 700;
  cursor: pointer;
  box-shadow: ${({ $active, $color }) => ($active ? `0 0 12px ${$color}` : "none")};
  transition: background-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;

  &:hover {
    transform: scale(1.08);
  }
`;

const TagFilterChoices = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
`;

const TagFilterInput = styled.input`
  width: 100%;
  padding: 9px 10px;
  color: #fff;
  background: #101316;
  border: 1px solid #454f59;
  border-radius: 7px;
  font: inherit;
  font-size: 13px;
`;

const TagFilterSuggestions = styled.div`
  display: grid;
  gap: 3px;
  max-height: 180px;
  margin-top: 6px;
  overflow-y: auto;
`;

const TagSuggestionButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 7px 9px;
  color: #dce8f3;
  background: transparent;
  border: 0;
  border-radius: 6px;
  text-align: left;
  cursor: pointer;

  span:last-child {
    color: #9dc5e8;
    font-size: 12px;
  }

  &:hover {
    background: #263340;
  }
`;

const TagFilterChip = styled.button`
  padding: 5px 9px;
  color: #fff;
  background: #35516a;
  border: 1px solid #78a6ce;
  border-radius: 999px;
  cursor: pointer;

  &:hover {
    background: #456985;
  }
`;

const ClearFiltersButton = styled.button`
  margin-top: 12px;
  padding: 5px 0;
  color: #9dc5e8;
  background: transparent;
  border: 0;
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &:hover {
    color: #d2e8fa;
    text-decoration: underline;
  }
`;

const ProblemTagList = styled.div`
  position: absolute;
  top: calc(100% + 5px);
  left: 8px;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: min(460px, calc(100vw - 32px));
  padding: 7px;
  background: #101923;
  border: 1px solid #43576b;
  border-radius: 8px;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.4);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 140ms ease, visibility 0s linear 350ms;

  tr:hover & {
    opacity: 1;
    visibility: visible;
    transition-delay: 450ms;
  }

  @media (hover: none) {
    position: static;
    max-width: 100%;
    margin-top: 6px;
    padding: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
    opacity: 1;
    visibility: visible;
    transition: none;
  }
`;

const ProblemTag = styled.span`
  padding: 3px 7px;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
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

const ProblemNameCell = styled(Td)`
  position: relative;

  tr:hover & {
    z-index: 1;
  }
`;

const ProblemCellLink = styled(Link)`
  display: block;
  color: inherit;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const CreateBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  width: min(100%, 1120px);
  margin: 20px auto 0;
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

export default function Playground() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [randomQuote, setRandomQuote] = useState("");
  const [problems, setProblems] = useState<Problem[]>([]);
  const [nameSearch, setNameSearch] = useState("");
  const [tagFilterSearch, setTagFilterSearch] = useState("");
  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [filterPopupOpen, setFilterPopupOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const user = auth.currentUser;
   const [coinCount, setCoinCount] = useState<number | null>(null);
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
    const fetchProblems = async () => {
      const [problemSnapshot, challengeSnapshot] = await Promise.all([
        getDocs(collection(db, "problems")),
        getDocs(collection(db, "challenges")),
      ]);
      const list: Problem[] = [];
      problemSnapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          number: data.number,
          name: data.name,
          path: `/problems/${data.number}`,
          isChallenge: data.isChallenge === true,
          solvers: data.solvers || 0,
          submissions: data.submissions || 0,
          difficulty: displayDifficulty(data),
          tags: normalizeProblemTags(data.tags),
          hasSubtasks: subtaskListOf(data.subtasks).length > 0,
        });
      });
      challengeSnapshot.forEach((doc) => {
        const data = doc.data();
        const number = Number(data.number);
        if (!Number.isInteger(number)) return;
        list.push({
          id: `legacy-challenge-${doc.id}`,
          number,
          name: typeof data.name === "string" ? data.name : "Untitled Challenge",
          path: `/problems/challenge-id-${doc.id}`,
          isChallenge: true,
          solvers: Array.isArray(data.participants) ? data.participants.length : 0,
          submissions: typeof data.submissions === "number" ? data.submissions : 0,
          difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
          tags: [],
          hasSubtasks: false,
        });
      });
      list.sort((a, b) => a.number - b.number || Number(a.isChallenge) - Number(b.isChallenge));
      setProblems(list);
    };

    fetchProblems();
  }, []);

  async function onLogOut() {
    try {
      await auth.signOut();
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  }

  const normalizedNameSearch = nameSearch.trim().toLowerCase();
  const availableTagsByKey = new Map<string, string>();
  problems.forEach((problem) => {
    problem.tags.forEach((tag) => {
      const key = tag.toLowerCase();
      if (!availableTagsByKey.has(key)) availableTagsByKey.set(key, tag);
    });
  });
  const availableTags = [...availableTagsByKey.values()].sort((left, right) =>
    left.localeCompare(right)
  );
  const normalizedTagFilterSearch = tagFilterSearch.trim().toLowerCase();
  const subtaskQuery =
    normalizedTagFilterSearch === "#subtask" ||
    normalizedTagFilterSearch === "subtask" ||
    normalizedTagFilterSearch === "#";
  const matchingTags = normalizedTagFilterSearch
    ? availableTags.filter(
        (tag) =>
          tag.toLowerCase().includes(normalizedTagFilterSearch) &&
          !selectedTags.includes(tag.toLowerCase())
      )
    : [];
  const activeFilterCount = selectedDifficulties.length + selectedTags.length;
  const filteredProblems = problems.filter((problem) => {
    const matchesName =
      !normalizedNameSearch || problem.name.toLowerCase().includes(normalizedNameSearch);
    const matchesDifficulty =
      selectedDifficulties.length === 0 || selectedDifficulties.includes(problem.difficulty);
    const realTags = selectedTags.filter((tag) => tag !== "#subtask");
    const matchesTag =
      (realTags.length === 0 || problem.tags.some((tag) => realTags.includes(tag.toLowerCase()))) &&
      (!selectedTags.includes("#subtask") || problem.hasSubtasks);
    return matchesName && matchesDifficulty && matchesTag;
  });
  const pageCount = Math.max(1, Math.ceil(filteredProblems.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleProblems = filteredProblems.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleDifficulty = (difficulty: string) => {
    setSelectedDifficulties((current) =>
      current.includes(difficulty)
        ? current.filter((value) => value !== difficulty)
        : [...current, difficulty]
    );
  };

  const addTagFilter = (tag: string) => {
    const tagKey = tag.toLowerCase();
    setSelectedTags((current) => (current.includes(tagKey) ? current : [...current, tagKey]));
    setTagFilterSearch("");
  };

  const removeTagFilter = (tag: string) => {
    const tagKey = tag.toLowerCase();
    setSelectedTags((current) => current.filter((value) => value !== tagKey));
  };

  const clearFilters = () => {
    setSelectedDifficulties([]);
    setSelectedTags([]);
  };

  return (
    <Wrapper>
      <BigIcon>
 <svg width="200" height="200" viewBox="0 0 1024 1024" className="icon"  version="1.1" xmlns="http://www.w3.org/2000/svg"><path d="M602.587685 727.095869c7.981294-58.263445 57.465316-115.728761 73.427903-131.691348 94.977397-91.784879 97.371785-242.631333 5.586906-337.60873s-243.429462-97.371785-338.406859-5.586906-97.371785 243.429462-5.586905 338.406859l5.586905 5.586906c15.962588 15.164458 65.44661 72.629774 73.427904 131.691348 1.596259 17.558846 3.192518 35.117693 2.394388 51.87841h180.377241c0.798129-17.558846 1.596259-35.117693 3.192517-52.676539z" fill="#FFECBA" /><path d="M600.193297 795.734996H419.017927c-3.990647 0-7.981294-1.596259-11.173812-4.788776-3.192518-3.192518-4.788776-7.183164-4.788776-11.173812 0-16.760717-0.798129-33.521434-2.394388-50.282151-7.183164-51.87841-51.87841-105.353079-68.639127-122.113796l-5.586906-5.586905c-47.887763-48.685892-73.427903-113.334373-71.831644-181.9735s28.732658-131.691348 77.41855-179.579111 113.334373-73.427903 181.973499-71.831645c67.840998 0.798129 131.691348 28.732658 179.579112 77.41855s73.427903 113.334373 71.831645 181.9735c-0.798129 67.840998-28.732658 131.691348-77.418551 179.579111-15.962588 15.164458-61.455963 69.437256-68.639127 122.113796-1.596259 16.760717-3.192518 33.521434-2.394388 50.282151 0 3.990647-1.596259 7.981294-4.788776 11.173812-3.990647 3.192518-7.981294 4.788776-11.971941 4.788776z m-165.212783-31.925175h149.250195c0-12.77007 1.596259-25.54014 2.394388-38.310211 10.375682-74.226033 77.41855-139.672642 78.21668-140.470771 43.098987-41.502728 67.042868-97.371785 67.840998-157.231489 0.798129-59.859704-21.549493-116.52689-63.052222-158.827748-41.502728-43.098987-97.371785-67.042868-157.231488-67.840997C453.33749 199.532346 396.670304 221.879969 354.369447 263.382697c-43.098987 41.502728-67.042868 97.371785-67.840998 157.231489-0.798129 59.859704 21.549493 116.52689 63.052221 158.827747l4.788777 4.788776c0.798129 0.798129 67.840998 67.042868 78.216679 140.470772 1.596259 13.5682 2.394388 26.33827 2.394388 39.10834z" fill="" /><path d="M418.219797 902.684334c-2.394388 53.474669 37.512081 99.766173 91.78488 105.353078 53.474669-4.788776 94.179267-51.080281 91.784879-105.353078 0-39.906469-1.596259-85.399844-1.596259-123.710055H419.017927c0.798129 38.31021-0.798129 83.803585-0.79813 123.710055z" fill="#B2DAF6" /><path d="M510.004677 1024h-1.596259c-62.254092-5.586906-108.545596-59.061574-106.151208-121.315666 0-18.356976 0-37.512081 0.798129-55.869057 0-22.347623 0.798129-46.291504 0.798129-67.042869 0-3.990647 1.596259-7.981294 4.788777-11.173811 3.192518-3.192518 7.183164-4.788776 11.173811-4.788776h181.17537c3.990647 0 7.981294 1.596259 11.173812 4.788776 3.192518 3.192518 4.788776 7.183164 4.788776 11.173811 0 19.953235 0 43.098987 0.798129 65.44661 0 19.155105 0.798129 39.10834 0.79813 57.465316 2.394388 62.254092-43.897116 115.728761-106.949338 121.315666h-1.596258z m-75.024163-228.265004c0 16.760717 0 34.319564-0.798129 51.080281 0 19.155105-0.798129 38.31021-0.798129 55.869057v0.798129c-1.596259 44.695246 31.127046 83.005456 75.822291 88.592362 44.695246-4.788776 78.21668-43.098987 75.822292-88.592362 0-19.155105 0-38.31021-0.79813-57.465316 0-16.760717-0.798129-34.319564-0.798129-50.282151H434.980514zM418.219797 902.684334z" fill="" /><path d="M633.714731 795.734996H378.313328c-8.779423 0-15.962588-7.183164-15.962588-15.962588s7.183164-15.962588 15.962588-15.962587h255.401403c8.779423 0 15.962588 7.183164 15.962588 15.962587s-7.183164 15.962588-15.962588 15.962588zM601.789556 861.181606H418.219797c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962588h183.569759c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588zM601.789556 919.445051H418.219797c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962588h183.569759c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588z" fill="" /><path d="M478.877631 795.734996c-8.779423 0-15.962588-7.183164-15.962588-15.962588 0-1.596259-2.394388-144.461419-2.394388-209.109898h-3.990647c-19.953235 0-34.319564-5.586906-43.897116-15.962588-8.779423-8.779423-12.77007-21.549493-11.971941-36.713952 0.798129-12.77007 7.183164-41.502728 50.282151-41.502728 12.77007 0 23.145752 3.192518 29.530787 10.375682 11.971941 11.971941 11.971941 29.530787 11.173812 50.282152v0.798129h31.925175V526.765394c0-31.925175 18.356976-49.484022 51.080281-49.484022 13.5682 0 24.742011 5.586906 32.723304 15.164458 6.385035 7.981294 10.375682 19.155105 10.375682 30.328917 0 23.943882-15.962588 48.685892-44.695245 48.685892h-17.558847v208.311769c0 8.779423-7.183164 15.962588-15.962587 15.962588s-15.962588-7.183164-15.962588-15.962588V571.460639h-31.925175c0.798129 63.850351 2.394388 206.715511 2.394388 208.311769 0.798129 8.779423-5.586906 15.962588-15.164458 15.962588z m77.41855-256.199532h17.558846c10.375682 0 12.77007-11.971941 12.77007-16.760717 0-3.990647-0.798129-7.981294-3.192517-10.375682-0.798129-1.596259-3.192518-3.192518-7.981294-3.192518-16.760717 0-19.155105 3.990647-19.155105 17.558847v12.77007z m-105.353079-30.328917c-17.558846 0-17.558846 5.586906-18.356976 11.971941 0 5.586906 0.798129 10.375682 3.192518 12.77007 3.192518 3.192518 11.173811 5.586906 20.751364 5.586906h3.990647v-0.79813c0-10.375682 0-25.54014-2.394388-27.934528-0.798129-0.798129-2.394388-1.596259-7.183165-1.596259zM332.819953 435.778644c-8.779423 0-15.962588-7.183164-15.962587-15.962588C316.857366 320.848012 398.266563 239.438815 498.032736 239.438815c8.779423 0 15.962588 7.183164 15.962587 15.962588s-7.183164 15.962588-15.962587 15.962588c-82.207327 0-149.250195 67.042868-149.250195 148.452065 0 8.779423-7.183164 15.962588-15.962588 15.962588zM153.240842 444.558067H98.968044c-8.779423 0-15.962588-7.183164-15.962588-15.962588s7.183164-15.962588 15.962588-15.962587h54.272798c8.779423 0 15.962588 7.183164 15.962587 15.962587s-7.183164 15.962588-15.962587 15.962588zM925.031956 444.558067h-54.272798c-8.779423 0-15.962588-7.183164-15.962587-15.962588s7.183164-15.962588 15.962587-15.962587h54.272798c8.779423 0 15.962588 7.183164 15.962588 15.962587s-7.183164 15.962588-15.962588 15.962588zM512.399065 85.399844c-8.779423 0-15.962588-7.183164-15.962588-15.962588V15.962588c0-8.779423 7.183164-15.962588 15.962588-15.962588s15.962588 7.183164 15.962587 15.962588v54.272798c0 8.779423-7.183164 15.164458-15.962587 15.164458z" fill="" /><path d="M234.650039 205.119252c-3.990647 0-7.981294-1.596259-11.173811-4.788777l-38.310211-38.31021c-6.385035-6.385035-6.385035-15.962588 0-22.347623 6.385035-6.385035 15.962588-6.385035 22.347623 0l38.31021 38.310211c6.385035 6.385035 6.385035 15.962588 0 22.347622-3.192518 3.192518-7.183164 4.788776-11.173811 4.788777z" fill="" /><path d="M781.368667 205.119252c-3.990647 0-7.981294-1.596259-11.173811-4.788777-6.385035-6.385035-6.385035-15.962588 0-22.347622l38.31021-38.310211c6.385035-6.385035 15.962588-6.385035 22.347623 0s6.385035 15.962588 0 22.347623l-38.31021 38.31021c-3.192518 3.192518-7.183164 4.788776-11.173812 4.788777z" fill="" /></svg>
 </BigIcon>  <Quote>{randomQuote}</Quote>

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

      <FilterBar>
        <ProblemNameSearchInput
          type="search"
          aria-label={t("playground.search")}
          placeholder={t("playground.search")}
          value={nameSearch}
          onChange={(event) => setNameSearch(event.target.value)}
        />
        <FilterAnchor>
          <FilterButton
            type="button"
            aria-expanded={filterPopupOpen}
            aria-label={`${t("playground.filters")}${activeFilterCount ? `, ${activeFilterCount} active` : ""}`}
            onClick={() => setFilterPopupOpen((open) => !open)}
          >
            {t("playground.filters")}{activeFilterCount ? ` (${activeFilterCount})` : ""}
          </FilterButton>
          {filterPopupOpen && (
            <FilterPopup aria-label={t("playground.problemFilters")}>
              <FilterSection>
                <FilterSectionHeading>{t("playground.difficulty")}</FilterSectionHeading>
                <DifficultyChoices role="group" aria-label={t("playground.filterDifficulty")}>
                  {Object.entries(difficultyColors).map(([difficulty, color]) => {
                    const active = selectedDifficulties.includes(difficulty);
                    return (
                      <DifficultyCircle
                        key={difficulty}
                        type="button"
                        $color={color}
                        $active={active}
                        aria-label={t("playground.difficultyLevel", { difficulty })}
                        aria-pressed={active}
                        onClick={() => toggleDifficulty(difficulty)}
                      >
                        {difficulty}
                      </DifficultyCircle>
                    );
                  })}
                </DifficultyChoices>
              </FilterSection>
              <FilterSection>
                <FilterSectionHeading>{t("playground.tags")}</FilterSectionHeading>
                <TagFilterInput
                  type="search"
                  aria-label={t("playground.searchTags")}
                  placeholder={t("playground.searchTags")}
                  value={tagFilterSearch}
                  onChange={(event) => setTagFilterSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      if (subtaskQuery) {
                        event.preventDefault();
                        addTagFilter("#subtask");
                        return;
                      }
                      const exactMatch = availableTags.find(
                        (tag) => tag.toLowerCase() === normalizedTagFilterSearch
                      );
                      const tagToAdd = exactMatch || (matchingTags.length === 1 ? matchingTags[0] : null);
                      if (!tagToAdd) return;
                      event.preventDefault();
                      addTagFilter(tagToAdd);
                    }
                  }}
                />
                {normalizedTagFilterSearch && (
                  <TagFilterSuggestions role="group" aria-label={t("playground.matchingTags")}>
                    {subtaskQuery && !selectedTags.includes("#subtask") ? (
                      <TagSuggestionButton type="button" onClick={() => addTagFilter("#subtask")}>
                        <span>#subtask</span>
                        <span>{t("problems.subtaskSearch")}</span>
                      </TagSuggestionButton>
                    ) : null}
                    {matchingTags.length > 0 ? (
                      matchingTags.slice(0, 8).map((tag) => (
                        <TagSuggestionButton
                          key={tag.toLowerCase()}
                          type="button"
                          onClick={() => addTagFilter(tag)}
                        >
                          <span>{tag}</span>
                          <span>{t("playground.add")}</span>
                        </TagSuggestionButton>
                      ))
                    ) : subtaskQuery ? null : (
                      <span>{t("playground.noTags")}</span>
                    )}
                  </TagFilterSuggestions>
                )}
                {selectedTags.length > 0 && (
                  <TagFilterChoices role="group" aria-label={t("playground.addedTagFilters")}>
                    {selectedTags.map((tag) => (
                      <TagFilterChip
                        key={tag}
                        type="button"
                        aria-label={t("playground.removeTagFilter", { tag: tag === "#subtask" ? t("problems.subtaskSearch") : tag })}
                        onClick={() => removeTagFilter(tag)}
                      >
                        {tag === "#subtask" ? t("problems.subtaskSearch") : tag} ×
                      </TagFilterChip>
                    ))}
                  </TagFilterChoices>
                )}
              </FilterSection>
              {activeFilterCount > 0 && (
                <ClearFiltersButton type="button" onClick={clearFilters}>
                  {t("playground.clearFilters")}
                </ClearFiltersButton>
              )}
            </FilterPopup>
          )}
        </FilterAnchor>
        <MakeProblemSetButton type="button" onClick={() => navigate("/problem-sets?create=true")}>
          {t("problemSets.make")}
        </MakeProblemSetButton>
      </FilterBar>

      {/* Problems Table */}
      <ProblemTable>
        <thead>
          <tr>
            <Th>{t("playground.number")}</Th>
            <Th>{t("playground.name")}</Th>
            <Th>{t("playground.solvers")}</Th>
            <Th>{t("playground.submissions")}</Th>
            <Th>{t("playground.difficulty")}</Th>
          </tr>
        </thead>
        <tbody>
          {filteredProblems.length === 0 ? (
            <tr>
              <Td colSpan={5}>{t("playground.noMatches")}</Td>
            </tr>
          ) : visibleProblems.map((problem) => (
            <tr key={problem.id}>
              <Td
                $color={difficultyColors[problem.difficulty]}
              >
                <ProblemCellLink to={problem.path}>{problem.number}</ProblemCellLink>
              </Td>
              <ProblemNameCell
                $color={difficultyColors[problem.difficulty]}
              >
                <ProblemCellLink to={problem.path}>
                  {problem.isChallenge && (
                    <span style={{ marginRight: 8, color: "#b28cff", fontWeight: 700 }}>
                      Challenge
                    </span>
                  )}
                  {problem.name}
                  {problem.hasSubtasks ? <SubtaskBadge>{t("problems.subtask")}</SubtaskBadge> : null}
                  {problem.tags.length > 0 && (
                    <ProblemTagList aria-label={t("playground.tags")}>
                      {problem.tags.map((tag, index) => (
                        <ProblemTag key={`${tag}-${index}`}>{tag}</ProblemTag>
                      ))}
                    </ProblemTagList>
                  )}
                </ProblemCellLink>
              </ProblemNameCell>
              <Td style={{ color: difficultyColors[problem.difficulty] }} >{problem.solvers}</Td>
              <Td style={{ color: difficultyColors[problem.difficulty] }}>{problem.submissions}</Td>
              <Td style={{ color: difficultyColors[problem.difficulty] }}>
                {problem.difficulty}
              </Td>
            </tr>
          ))}
        </tbody>
      </ProblemTable>
      {filteredProblems.length > 0 ? (
        <ResultPager
          page={safePage}
          pageCount={pageCount}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null}
      <CreateBar>
        <CreateButton type="button" onClick={() => navigate("/create-problem")}>
          {t("playground.createProblem")}
        </CreateButton>
      </CreateBar>
    </Wrapper>
  );
}
