import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styled from "styled-components";
import { addDoc, collection, getDocs, setDoc } from "firebase/firestore";
import { personRef } from "../game/gamma-people";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import {
  CATEGORY_TYPES,
  STUDY_VS_STUDYING_NOTICE,
  categoryTypeLabel,
  suggestionsFor,
  type CategoryType,
} from "../game/gammas";

type Gamma = {
  id: string;
  name: string;
  description: string;
  categoryType: CategoryType;
  category: string;
  ownerNickname: string;
  forumCount: number;
  chatCount: number;
  createdAt: string;
};

const Page = styled.main`
  width: min(960px, calc(100% - 48px));
  margin: 84px auto 48px;
  color: white;
`;

const TitleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 32px;
`;

const Lead = styled.p`
  margin: 0 0 24px;
  color: #b5b5b5;
  line-height: 1.5;
`;

const Notice = styled.aside`
  background: #143044;
  border: 1px solid #1d4e89;
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 20px;
`;

const NoticeTitle = styled.strong`
  display: block;
  margin-bottom: 6px;
`;

const NoticeBody = styled.p`
  margin: 0;
  color: #c5d6e4;
  line-height: 1.5;
  font-size: 14px;
`;

const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
`;

const Chip = styled.button<{ $active?: boolean }>`
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#3a3a3a")};
  background: ${({ $active }) => ($active ? "#143044" : "#1a1a1a")};
  color: white;
  border-radius: 999px;
  padding: 6px 12px;
  cursor: pointer;
`;

const Grid = styled.div`
  display: grid;
  gap: 12px;
`;

const Card = styled(Link)`
  display: block;
  padding: 16px;
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  color: white;
  text-decoration: none;

  &:hover {
    border-color: #1d9bf0;
  }
`;

const CardMeta = styled.div`
  color: #8b8b8b;
  font-size: 13px;
  margin-top: 6px;
`;

const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.72);
  z-index: 3000;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
`;

const ModalContent = styled.div`
  width: min(560px, 100%);
  max-height: 85vh;
  overflow-y: auto;
  padding: 20px;
  background: #121212;
  border: 1px solid #2c5282;
  border-radius: 16px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
`;

const Form = styled.form`
  display: grid;
  gap: 12px;
`;

const ModalActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Field = styled.label`
  display: grid;
  gap: 6px;
  font-weight: 700;
`;

const Input = styled.input`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  box-sizing: border-box;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 90px;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  resize: vertical;
  box-sizing: border-box;
`;

const Button = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 10px 16px;
  background: #1d9bf0;
  color: white;
  font-weight: 700;
  cursor: pointer;
  justify-self: start;

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
`;

const GhostButton = styled(Button)`
  background: #2c3e50;
`;

const Error = styled.p`
  margin: 0;
  color: #ff8a8a;
`;

const SuggestionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

export default function Gammas() {
  const navigate = useNavigate();
  const [gammas, setGammas] = useState<Gamma[]>([]);
  const [filter, setFilter] = useState<CategoryType | "all">("all");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryType, setCategoryType] = useState<CategoryType>("classification");
  const [category, setCategory] = useState("Mathematics");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [showStudyNotice, setShowStudyNotice] = useState(false);

  useEffect(() => {
    const load = async () => {
      const snapshot = await getDocs(collection(db, "gammas"));
      setGammas(
        snapshot.docs
          .map((entry) => {
            const data = entry.data();
            return {
              id: entry.id,
              name: data.name || "Untitled Gamma",
              description: data.description || "",
              categoryType: data.categoryType || "classification",
              category: data.category || "",
              ownerNickname: data.ownerNickname || "",
              forumCount: data.forumCount || 0,
              chatCount: data.chatCount || 0,
              createdAt: data.createdAt || "",
            };
          })
          .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      );
    };

    load().catch((loadError) => console.error("Error loading gammas:", loadError));
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setCreateOpen(false);
        setShowStudyNotice(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [createOpen, busy]);

  const visible = useMemo(
    () => (filter === "all" ? gammas : gammas.filter((gamma) => gamma.categoryType === filter)),
    [filter, gammas]
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const user = auth.currentUser;
    if (!user) {
      navigate("/login");
      return;
    }
    if (!name.trim() || !category.trim()) {
      setError("A Gamma needs a name and a category.");
      return;
    }

    setBusy(true);
    try {
      const profile = await getUserDocument(user.uid);
      const nickname = profile?.data()?.nickname;
      if (!nickname) {
        setError("Set a nickname before creating a Gamma.");
        return;
      }

      const created = await addDoc(collection(db, "gammas"), {
        name: name.trim(),
        description: description.trim(),
        categoryType,
        category: category.trim(),
        ownerUID: user.uid,
        ownerNickname: nickname,
        createdAt: new Date().toISOString(),
        forumCount: 0,
        chatCount: 0,
      });
      await setDoc(personRef(created.id, user.uid), {
        uid: user.uid,
        nickname,
        role: "owner",
        banned: false,
        joinedAt: new Date().toISOString(),
      });
      navigate(`/gammas/${created.id}`);
    } catch (submitError) {
      console.error("Error creating gamma:", submitError);
      setError("Could not create this Gamma.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <TitleRow>
          <Title>Gammas</Title>
          <Button
            type="button"
            onClick={() => {
              setShowStudyNotice(false);
              setCreateOpen(true);
            }}
          >
            Create Gamma
          </Button>
        </TitleRow>
        <Lead>
          Gammas are user-made communities, like a forum board or a subreddit. Each Gamma has one
          category, then as many forums and chats as the community needs.
        </Lead>

        <Filters>
          <Chip $active={filter === "all"} onClick={() => setFilter("all")}>
            All
          </Chip>
          {CATEGORY_TYPES.map((type) => (
            <Chip
              key={type.id}
              $active={filter === type.id}
              onClick={() => setFilter(type.id)}
            >
              {type.label}
            </Chip>
          ))}
        </Filters>

        <Grid>
          {visible.length === 0 && <CardMeta>No Gammas in this category yet.</CardMeta>}
          {visible.map((gamma) => (
            <Card key={gamma.id} to={`/gammas/${gamma.id}`}>
              <strong>{gamma.name}</strong>
              <CardMeta>
                {categoryTypeLabel(gamma.categoryType)} · {gamma.category} · {gamma.forumCount}{" "}
                forums · {gamma.chatCount} chats
                {gamma.ownerNickname ? ` · by ${gamma.ownerNickname}` : ""}
              </CardMeta>
              {gamma.description && <CardMeta>{gamma.description}</CardMeta>}
            </Card>
          ))}
        </Grid>

        {createOpen && (
          <ModalOverlay
            onClick={() => {
              if (!busy) {
                setCreateOpen(false);
                setShowStudyNotice(false);
              }
            }}
          >
            <ModalContent onClick={(event) => event.stopPropagation()}>
              <Form onSubmit={handleSubmit}>
                <strong>Create a Gamma</strong>
                <Field>
                  Name
                  <Input value={name} onChange={(event) => setName(event.target.value)} required />
                </Field>
                <Field>
                  Description
                  <TextArea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="What is this community for?"
                  />
                </Field>
                <Field>
                  Category type
                  <SuggestionRow>
                    {CATEGORY_TYPES.map((type) => (
                      <Chip
                        key={type.id}
                        type="button"
                        $active={categoryType === type.id}
                        onClick={() => {
                          setCategoryType(type.id);
                          const next = suggestionsFor(type.id)[0] || "";
                          setCategory(next);
                          setShowStudyNotice(false);
                        }}
                      >
                        {type.label}
                      </Chip>
                    ))}
                  </SuggestionRow>
                  <CardMeta>{CATEGORY_TYPES.find((type) => type.id === categoryType)?.hint}</CardMeta>
                </Field>
                <Field>
                  Category
                  <Input
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setShowStudyNotice(false);
                    }}
                    placeholder={
                      categoryType === "affiliation"
                        ? "Seoul National University, Gyeonggibuk Science High School..."
                        : "Choose or write a category"
                    }
                    required
                  />
                  {suggestionsFor(categoryType).length > 0 && (
                    <SuggestionRow>
                      {suggestionsFor(categoryType).map((suggestion) => (
                        <Chip
                          key={suggestion}
                          type="button"
                          $active={category === suggestion}
                          onClick={() => {
                            setCategory(suggestion);
                            setShowStudyNotice(
                              categoryType === "objective" &&
                                (suggestion === "Study" || suggestion === "Studying")
                            );
                          }}
                        >
                          {suggestion}
                        </Chip>
                      ))}
                    </SuggestionRow>
                  )}
                </Field>
                {showStudyNotice && categoryType === "objective" && (
                  <Notice>
                    <NoticeTitle>{STUDY_VS_STUDYING_NOTICE.title}</NoticeTitle>
                    <NoticeBody>{STUDY_VS_STUDYING_NOTICE.body}</NoticeBody>
                  </Notice>
                )}
                {error && <Error>{error}</Error>}
                <ModalActions>
                  <Button type="submit" disabled={busy}>
                    {busy ? "Creating..." : "Create Gamma"}
                  </Button>
                  <GhostButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setCreateOpen(false);
                      setShowStudyNotice(false);
                    }}
                  >
                    Cancel
                  </GhostButton>
                </ModalActions>
              </Form>
            </ModalContent>
          </ModalOverlay>
        )}
      </Page>
    </>
  );
}
