import { useState, type KeyboardEvent } from "react";
import styled from "styled-components";
import { normalizeProblemTags, splitProblemTagInput } from "../game/problem-tags";

const TagEditor = styled.div`
  display: grid;
  gap: 8px;
`;

const TagLabel = styled.label`
  display: grid;
  gap: 8px;
  font-weight: 600;
`;

const TagInputRow = styled.div`
  display: flex;
  gap: 8px;
`;

const TagInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  color: #fff;
  background: #0c0c0c;
  border: 1px solid #444;
  border-radius: 6px;
  font: inherit;
`;

const AddTagButton = styled.button`
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  align-self: center;
  display: grid;
  place-items: center;
  padding: 0;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 8px;
  font-size: 23px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: #374b5e;
  }
`;

const TagList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
`;

const TagChip = styled.button`
  padding: 5px 9px;
  color: #dce8f3;
  background: #263340;
  border: 1px solid #43576b;
  border-radius: 999px;
  cursor: pointer;

  &:hover {
    background: #374b5e;
  }
`;

const TagHelp = styled.span`
  color: #9aa4af;
  font-size: 12px;
  font-weight: 400;
`;

type ProblemTagsFieldProps = {
  tags: string[];
  onChange: (tags: string[]) => void;
  label?: string;
  inputId?: string;
};

export function ProblemTagsField({
  tags,
  onChange,
  label = "Tags",
  inputId = "problem-tags-input",
}: ProblemTagsFieldProps) {
  const [draft, setDraft] = useState("");

  const addDraftTags = () => {
    const additions = splitProblemTagInput(draft);
    if (additions.length === 0) return;
    onChange(normalizeProblemTags([...tags, ...additions]));
    setDraft("");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addDraftTags();
    }
  };

  return (
    <TagEditor>
      <TagLabel htmlFor={inputId}>{label}</TagLabel>
      <TagInputRow>
        <TagInput
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. geometry"
        />
        <AddTagButton type="button" aria-label="Add tag" title="Add tag" onClick={addDraftTags}>
          +
        </AddTagButton>
      </TagInputRow>
      <TagHelp>Press Enter or comma to add a tag. Select a tag to remove it.</TagHelp>
      {tags.length > 0 && (
        <TagList aria-label="Added problem tags">
          {tags.map((tag, index) => (
            <TagChip
              key={`${tag}-${index}`}
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(tags.filter((_, tagIndex) => tagIndex !== index))}
            >
              {tag} ×
            </TagChip>
          ))}
        </TagList>
      )}
    </TagEditor>
  );
}
