import { useState } from "react";
import { useLanguage } from "../language";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { newFlashcard, type Flashcard } from "./portfolio-body";
import "katex/dist/katex.min.css";

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-height: 0;
  padding: 16px;
  overflow: auto;
  background: #1e1e1e;
  border-radius: 10px;
  color: #fff;
`;

const ModeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

const ModeButton = styled.button<{ $active?: boolean }>`
  padding: 6px 12px;
  border: 1px solid ${({ $active }) => ($active ? "#ec4899" : "#3a4a59")};
  border-radius: 999px;
  background: ${({ $active }) => ($active ? "#3a2433" : "#141414")};
  color: #fff;
  font-weight: 700;
  cursor: pointer;
`;

const ActionButton = styled.button`
  padding: 8px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #243746;
  color: #fff;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const CardList = styled.div`
  display: grid;
  gap: 12px;
`;

const EditCard = styled.div`
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid #394a59;
  border-radius: 12px;
  background: #141414;
`;

const FieldLabel = styled.label`
  display: grid;
  gap: 6px;
  color: #d7e4ef;
  font-size: 13px;
  font-weight: 700;
`;

const Area = styled.textarea`
  min-height: 72px;
  padding: 8px 10px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e0e0e;
  color: #fff;
  font: inherit;
  resize: vertical;
`;

const StudyCard = styled.div`
  display: grid;
  gap: 12px;
  padding: 18px;
  border: 1px solid #394a59;
  border-radius: 14px;
  background: #101820;
`;

const Prompt = styled.div`
  min-height: 72px;
  color: #fff;
  line-height: 1.6;
`;

const AnswerInput = styled.textarea`
  min-height: 88px;
  padding: 10px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e0e0e;
  color: #fff;
  font: inherit;
  resize: vertical;
`;

const Result = styled.div<{ $ok?: boolean }>`
  padding: 10px 12px;
  border-radius: 8px;
  background: ${({ $ok }) => ($ok ? "rgba(46, 204, 113, 0.16)" : "rgba(236, 72, 153, 0.14)")};
  color: ${({ $ok }) => ($ok ? "#b7f7cf" : "#ffd0e4")};
`;

const Muted = styled.p`
  margin: 0;
  color: #9eacb8;
`;

function sameAnswer(left: string, right: string) {
  return left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase();
}

export default function FlashcardEditor({
  cards,
  readOnly = false,
  onChange,
}: {
  cards: Flashcard[];
  readOnly?: boolean;
  onChange: (cards: Flashcard[]) => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"edit" | "view">(readOnly ? "view" : "edit");
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [verdict, setVerdict] = useState<"correct" | "incorrect" | "recalled" | null>(null);
  const [knew, setKnew] = useState(0);
  const [missed, setMissed] = useState(0);
  const active = Math.min(index, Math.max(0, cards.length - 1));
  const card = cards[active];

  const resetAttempt = () => {
    setAnswer("");
    setVerdict(null);
  };

  const goTo = (next: number) => {
    if (cards.length === 0) return;
    setIndex((next + cards.length) % cards.length);
    resetAttempt();
  };

  const updateCard = (cardId: string, patch: Partial<Flashcard>) => {
    onChange(cards.map((entry) => (entry.id === cardId ? { ...entry, ...patch } : entry)));
  };

  return (
    <Wrap>
      <ModeRow>
        {!readOnly && (
          <ModeButton type="button" $active={mode === "edit"} onClick={() => setMode("edit")}>
            {t("flashcard.edit")}
          </ModeButton>
        )}
        <ModeButton type="button" $active={mode === "view"} onClick={() => setMode("view")}>
          {t("flashcard.view")}
        </ModeButton>
        {mode === "view" && cards.length > 0 && (
          <Muted>
            {active + 1} / {cards.length}
            {knew + missed > 0 ? ` · ${t("flashcard.session", { knew, missed })}` : ""}
          </Muted>
        )}
      </ModeRow>

      {mode === "edit" && !readOnly ? (
        <>
          <CardList>
            {cards.length === 0 && <Muted>{t("flashcard.noCards")}</Muted>}
            {cards.map((entry, cardIndex) => (
              <EditCard key={entry.id}>
                <FieldLabel>
                  {t("flashcard.front", { number: cardIndex + 1 })}
                  <Area
                    value={entry.front}
                    placeholder={t("flashcard.prompt")}
                    onChange={(event) => updateCard(entry.id, { front: event.target.value })}
                  />
                </FieldLabel>
                <FieldLabel>
                  {t("flashcard.back")}
                  <Area
                    value={entry.back}
                    placeholder={t("flashcard.answer")}
                    onChange={(event) => updateCard(entry.id, { back: event.target.value })}
                  />
                </FieldLabel>
                <ActionButton
                  type="button"
                  onClick={() => onChange(cards.filter((item) => item.id !== entry.id))}
                >
                  {t("flashcard.delete")}
                </ActionButton>
              </EditCard>
            ))}
          </CardList>
          <ActionButton
            type="button"
            onClick={() => {
              const created = newFlashcard();
              onChange([...cards, created]);
            }}
          >
            {t("flashcard.addCard")}
          </ActionButton>
        </>
      ) : cards.length === 0 || !card ? (
        <Muted>{t("flashcard.needCard")}</Muted>
      ) : (
        <StudyCard>
          <Prompt>
            {card.front.trim() ? (
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {card.front}
              </ReactMarkdown>
            ) : (
              <Muted>{t("flashcard.noPrompt")}</Muted>
            )}
          </Prompt>
          <FieldLabel>
            {t("flashcard.yourAnswer")}
            <AnswerInput
              value={answer}
              placeholder={t("flashcard.recallPlaceholder")}
              onChange={(event) => {
                setAnswer(event.target.value);
                setVerdict(null);
              }}
            />
          </FieldLabel>
          <ModeRow>
            <ActionButton
              type="button"
              disabled={!answer.trim()}
              onClick={() => setVerdict(sameAnswer(answer, card.back) ? "correct" : "incorrect")}
            >
              {t("flashcard.check")}
            </ActionButton>
            <ActionButton type="button" onClick={() => setVerdict("recalled")}>
              {t("flashcard.recall")}
            </ActionButton>
            <ActionButton
              type="button"
              onClick={() => {
                setMissed((count) => count + 1);
                resetAttempt();
              }}
            >
              {t("flashcard.again")}
            </ActionButton>
            <ActionButton
              type="button"
              onClick={() => {
                setKnew((count) => count + 1);
                goTo(active + 1);
              }}
            >
              {t("flashcard.knewIt")}
            </ActionButton>
            <ActionButton type="button" onClick={() => goTo(active - 1)}>
              {t("flashcard.previous")}
            </ActionButton>
            <ActionButton type="button" onClick={() => goTo(active + 1)}>
              {t("flashcard.next")}
            </ActionButton>
          </ModeRow>
          {verdict === "correct" && <Result $ok>{t("flashcard.correct")}</Result>}
          {verdict === "incorrect" && (
            <Result>
              {t("flashcard.incorrect")}
              {card.back.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {card.back}
                </ReactMarkdown>
              ) : null}
            </Result>
          )}
          {verdict === "recalled" && (
            <Result $ok>
              {card.back.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {card.back}
                </ReactMarkdown>
              ) : (
                t("flashcard.noAnswer")
              )}
            </Result>
          )}
        </StudyCard>
      )}
    </Wrap>
  );
}
