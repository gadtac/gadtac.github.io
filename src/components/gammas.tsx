import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styled from "styled-components";
import { addDoc, collection, getDocs, setDoc } from "firebase/firestore";
import { personRef } from "../game/gamma-people";
import { auth, db } from "../firebase";
import { useLanguage } from "../language";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import {
  CATEGORY_TYPES,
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
  official: boolean;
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

const SearchRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
`;

const SearchInput = styled.input`
  flex: 1;
  min-width: 180px;
  width: auto;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  box-sizing: border-box;
`;

const FilterAnchor = styled.div`
  position: relative;
  z-index: 40;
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
`;

const FilterPopup = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 40;
  display: grid;
  gap: 14px;
  width: min(380px, calc(100vw - 32px));
  max-height: min(70vh, 520px);
  overflow: auto;
  padding: 14px;
  background: #151b22;
  border: 1px solid #3a4a5c;
  border-radius: 12px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
`;

const FilterSection = styled.section`
  display: grid;
  gap: 6px;
`;

const FilterHeading = styled.h2`
  margin: 0;
  color: #fff;
  font-size: 14px;
`;

const FilterHint = styled.p`
  margin: 0;
  color: #9eacba;
  font-size: 12px;
  line-height: 1.4;
`;

const KeywordRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const KeywordCaption = styled.span`
  flex: none;
  color: #d7e4ef;
  font-size: 13px;
  font-weight: 700;
`;

const KeywordInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e141b;
  color: #fff;
  font: inherit;
`;

const AddKeyword = styled.button`
  flex: none;
  padding: 0 10px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #243746;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
`;

const KeywordList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const KeywordChip = styled.button`
  border: 1px solid #3a4a59;
  border-radius: 999px;
  padding: 4px 8px;
  background: #1d3a52;
  color: #fff;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
`;

const SuggestionChip = styled.button`
  border: 1px solid #3a4a59;
  border-radius: 999px;
  padding: 4px 10px;
  background: #121820;
  color: #d7e8f5;
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &:hover {
    border-color: #1d9bf0;
    color: #fff;
  }
`;

const FilterLabel = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  color: #e8edf2;
  font-size: 14px;
`;

const OfficialBadge = styled.span`
  display: inline-block;
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #3a3112;
  color: #f5c518;
  font-size: 12px;
  font-weight: 800;
  vertical-align: middle;
`;

const CardTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

const Purpose = styled.div`
  margin-top: 8px;
  color: #f2f6fa;
  font-size: 16px;
  font-weight: 700;
`;

const PurposeKind = styled.div`
  margin-top: 2px;
  color: #9eacba;
  font-size: 12px;
  font-weight: 600;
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
  const { t } = useLanguage();
  const headingFor = (id: CategoryType) =>
    id === "objective" ? t("gammas.objectives") : id === "affiliation" ? t("gammas.affiliation") : t("gammas.classification");
  const labelFor = (id: CategoryType) =>
    id === "objective" ? t("gammas.objective") : id === "affiliation" ? t("gammas.affiliation") : t("gammas.classification");
  const hintFor = (id: CategoryType) =>
    id === "objective" ? t("gammas.objectiveHint") : id === "affiliation" ? t("gammas.affiliationHint") : t("gammas.classificationHint");
  const [gammas, setGammas] = useState<Gamma[]>([]);
  const [queryText, setQueryText] = useState("");
  const [keywords, setKeywords] = useState<Record<CategoryType, string[]>>({
    classification: [],
    objective: [],
    affiliation: [],
  });
  const [keywordDraft, setKeywordDraft] = useState<Record<CategoryType, string>>({
    classification: "",
    objective: "",
    affiliation: "",
  });
  const [officialOnly, setOfficialOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryType, setCategoryType] = useState<CategoryType>("classification");
  const [category, setCategory] = useState("Mathematics");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [showStudyNotice, setShowStudyNotice] = useState(false);
  const [officialGamma, setOfficialGamma] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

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
              official: data.official === true,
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

  useEffect(() => {
    if (!filtersOpen) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-gamma-filters]")) return;
      setFiltersOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [filtersOpen]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    let alive = true;
    void getUserDocument(user.uid).then((profile) => {
      const data = profile?.data();
      if (!alive) return;
      setIsAdmin(data?.isAdmin === true || data?.nickname === "goto");
    });
    return () => {
      alive = false;
    };
  }, []);

  const keywordCount = CATEGORY_TYPES.reduce((count, type) => count + keywords[type.id].length, 0);
  const activeFilterCount = keywordCount + (officialOnly ? 1 : 0);

  const visible = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    const activeTypes = CATEGORY_TYPES.filter((type) => keywords[type.id].length > 0);
    return gammas.filter((gamma) => {
      if (officialOnly && !gamma.official) return false;
      if (activeTypes.length > 0) {
        const type = activeTypes.find((entry) => entry.id === gamma.categoryType);
        if (!type) return false;
        const category = gamma.category.toLowerCase();
        const matched = keywords[type.id].some((word) => category.includes(word.toLowerCase()));
        if (!matched) return false;
      }
      if (!needle) return true;
      const haystack = [
        gamma.name,
        gamma.description,
        gamma.category,
        gamma.ownerNickname,
        labelFor(gamma.categoryType),
        CATEGORY_TYPES.find((type) => type.id === gamma.categoryType)?.label ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [gammas, keywords, officialOnly, queryText, t]);

  const addKeyword = (type: CategoryType, raw = keywordDraft[type]) => {
    const word = raw.trim().replace(/\s+/g, " ");
    if (!word) return;
    setKeywords((current) => {
      const existing = current[type];
      if (existing.some((entry) => entry.toLowerCase() === word.toLowerCase())) return current;
      return { ...current, [type]: [...existing, word] };
    });
    setKeywordDraft((current) => ({ ...current, [type]: "" }));
  };

  const removeKeyword = (type: CategoryType, word: string) => {
    setKeywords((current) => ({
      ...current,
      [type]: current[type].filter((entry) => entry !== word),
    }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const user = auth.currentUser;
    if (!user) {
      navigate("/login");
      return;
    }
    if (!name.trim() || !category.trim()) {
      setError(t("gammas.needName"));
      return;
    }

    setBusy(true);
    try {
      const profile = await getUserDocument(user.uid);
      const nickname = profile?.data()?.nickname;
      if (!nickname) {
        setError(t("gammas.needNickname"));
        return;
      }

      const created = await addDoc(collection(db, "gammas"), {
        name: name.trim(),
        description: description.trim(),
        categoryType,
        category: category.trim(),
        ownerUID: user.uid,
        ownerNickname: nickname,
        official: isAdmin && officialGamma,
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
      setError(t("gammas.couldNotCreate"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <TitleRow>
          <Title>{t("gammas.title")}</Title>
          <Button
            type="button"
            onClick={() => {
              setShowStudyNotice(false);
              setCreateOpen(true);
            }}
          >
            {t("gammas.create")}
          </Button>
        </TitleRow>
        <Lead>
          {t("gammas.lead")}
        </Lead>

        <SearchRow>
          <SearchInput
            type="search"
            value={queryText}
            placeholder={t("gammas.search")}
            aria-label={t("gammas.search")}
            onChange={(event) => setQueryText(event.target.value)}
          />
          <FilterAnchor data-gamma-filters>
            <FilterButton
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              {t("gammas.filters")}{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </FilterButton>
            {filtersOpen && (
              <FilterPopup>
                {CATEGORY_TYPES.map((type) => {
                  const draft = keywordDraft[type.id];
                  const known = [
                    ...suggestionsFor(type.id),
                    ...gammas
                      .filter((gamma) => gamma.categoryType === type.id)
                      .map((gamma) => gamma.category),
                  ];
                  const options = [...new Set(known.map((entry) => entry.trim()).filter(Boolean))]
                    .filter((entry) => !keywords[type.id].some((word) => word.toLowerCase() === entry.toLowerCase()))
                    .filter((entry) => !draft.trim() || entry.toLowerCase().includes(draft.trim().toLowerCase()));
                  return (
                    <FilterSection key={type.id}>
                      <FilterHeading>{headingFor(type.id)}</FilterHeading>
                      <FilterHint>{hintFor(type.id)}</FilterHint>
                      <KeywordList>
                        {keywords[type.id].map((word) => (
                          <KeywordChip
                            key={word}
                            type="button"
                            onClick={() => removeKeyword(type.id, word)}
                          >
                            {word} ×
                          </KeywordChip>
                        ))}
                      </KeywordList>
                      <KeywordRow>
                        <KeywordCaption>{t("gammas.addKeyword")}</KeywordCaption>
                        <KeywordInput
                          value={draft}
                          placeholder={suggestionsFor(type.id)[0] || t("gammas.keywordPlaceholder")}
                          aria-label={`${headingFor(type.id)}: ${t("gammas.addKeyword")}`}
                          onChange={(event) =>
                            setKeywordDraft((current) => ({ ...current, [type.id]: event.target.value }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              addKeyword(type.id);
                            }
                          }}
                        />
                        <AddKeyword type="button" onClick={() => addKeyword(type.id)}>
                          {t("gammas.add")}
                        </AddKeyword>
                      </KeywordRow>
                      {options.length > 0 && (
                        <KeywordList>
                          {options.map((option) => (
                            <SuggestionChip
                              key={option}
                              type="button"
                              onClick={() => addKeyword(type.id, option)}
                            >
                              {option}
                            </SuggestionChip>
                          ))}
                        </KeywordList>
                      )}
                    </FilterSection>
                  );
                })}
                <FilterLabel>
                  <input
                    type="checkbox"
                    checked={officialOnly}
                    onChange={(event) => setOfficialOnly(event.target.checked)}
                  />
                  {t("gammas.onlyOfficial")}
                </FilterLabel>
              </FilterPopup>
            )}
          </FilterAnchor>
        </SearchRow>

        <Grid>
          {visible.length === 0 && <CardMeta>{t("gammas.noMatches")}</CardMeta>}
          {visible.map((gamma) => (
            <Card key={gamma.id} to={`/gammas/${gamma.id}`}>
              <CardTitle>
                <strong>{gamma.name}</strong>
                {gamma.official ? <OfficialBadge>{t("gammas.official")}</OfficialBadge> : null}
              </CardTitle>
              <Purpose>{gamma.category || t("gammas.noCategory")}</Purpose>
              <PurposeKind title={hintFor(gamma.categoryType)}>
                {labelFor(gamma.categoryType)}
              </PurposeKind>
              <CardMeta>
                {t("gammas.forumsChats", { forums: gamma.forumCount, chats: gamma.chatCount })}
                {gamma.ownerNickname ? ` · ${t("gammas.by", { name: gamma.ownerNickname })}` : ""}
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
                <strong>{t("gammas.createTitle")}</strong>
                <Field>
                  {t("gammas.name")}
                  <Input value={name} onChange={(event) => setName(event.target.value)} required />
                </Field>
                <Field>
                  {t("gammas.description")}
                  <TextArea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t("gammas.descriptionPlaceholder")}
                  />
                </Field>
                <Field>
                  {t("gammas.categoryType")}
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
                        {labelFor(type.id)}
                      </Chip>
                    ))}
                  </SuggestionRow>
                  <CardMeta>{hintFor(categoryType)}</CardMeta>
                </Field>
                <Field>
                  {t("gammas.category")}
                  <Input
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setShowStudyNotice(false);
                    }}
                    placeholder={
                      categoryType === "affiliation"
                        ? t("gammas.affiliationPlaceholder")
                        : t("gammas.chooseCategory")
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
                {isAdmin && (
                  <FilterLabel>
                    <input
                      type="checkbox"
                      checked={officialGamma}
                      onChange={(event) => setOfficialGamma(event.target.checked)}
                    />
                    {t("gammas.officialGamma")}
                  </FilterLabel>
                )}
                {showStudyNotice && categoryType === "objective" && (
                  <Notice>
                    <NoticeTitle>{t("gammas.studyTitle")}</NoticeTitle>
                    <NoticeBody>{t("gammas.studyBody")}</NoticeBody>
                  </Notice>
                )}
                {error && <Error>{error}</Error>}
                <ModalActions>
                  <Button type="submit" disabled={busy}>
                    {busy ? t("gammas.creating") : t("gammas.create")}
                  </Button>
                  <GhostButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setCreateOpen(false);
                      setShowStudyNotice(false);
                    }}
                  >
                    {t("editor.cancel")}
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
