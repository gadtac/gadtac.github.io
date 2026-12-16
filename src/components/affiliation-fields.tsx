import { useState, type ReactNode } from "react";
import styled from "styled-components";
import { BuildingIcon, SchoolIcon } from "./profile-icons";
import {
  MAX_AFFILIATION_LENGTH,
  MAX_AFFILIATIONS,
  addAffiliation,
  removeAffiliation,
} from "../game/profile-info";
import { KOREAN_SCHOOLS, visitingFromKorea } from "../game/korean-schools";
import { useLanguage } from "../language";
import { SchoolLabel } from "./school-label";

const Grid = styled.div<{ $fit?: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  width: ${({ $fit }) => ($fit ? "100%" : "520px")};
  max-width: 100%;
  min-width: 0;
`;

const Block = styled.div`
  display: grid;
  gap: 8px;
  min-width: 0;
`;

const Label = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: #c5d6ea;
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: 13px;
`;

const Remove = styled.button`
  border: 0;
  background: transparent;
  color: #ffb4b4;
  cursor: pointer;
  font-size: 14px;
  padding: 0 2px;
  line-height: 1;
`;

const AddRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px;
  align-items: center;
  gap: 12px;
  width: 100%;
`;

const AddInput = styled.input`
  width: 100%;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 999px;
  border: 1px solid #2f4361;
  background: rgba(255, 255, 255, 0.05);
  color: #f7f9fc;
  font: inherit;
  font-size: 13px;
`;

const Suggestions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Suggestion = styled.button`
  border: 1px solid #3d5270;
  border-radius: 999px;
  background: #18283d;
  color: #d7e6f8;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
`;

const AddButton = styled.button`
  width: 100%;
  border: 0;
  border-radius: 999px;
  padding: 7px 0;
  background: rgba(79, 139, 255, 0.9);
  color: white;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

function AffiliationEditor({
  label,
  icon,
  values,
  placeholder,
  suggestions,
  onChange,
}: {
  label: string;
  icon: ReactNode;
  values: string[];
  placeholder: string;
  suggestions?: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState("");
  const needle = draft.trim().toLocaleLowerCase();
  const matches = (suggestions || [])
    .filter((school) => !needle || school.toLocaleLowerCase().includes(needle))
    .filter((school) => !values.some((value) => value.toLocaleLowerCase() === school.toLocaleLowerCase()))
    .slice(0, 8);

  const submit = () => {
    const next = addAffiliation(values, draft);
    if (next.length !== values.length) {
      onChange(next);
      setDraft("");
    }
  };

  return (
    <Block>
      <Label>
        {icon}
        {label}
      </Label>
      <ChipRow>
        {values.map((value, index) => (
          <Chip key={`${value}-${index}`}>
            <SchoolLabel name={value} />
            <Remove type="button" onClick={() => onChange(removeAffiliation(values, index))}>
              ×
            </Remove>
          </Chip>
        ))}
      </ChipRow>
      {suggestions ? <p style={{ margin: 0, color: "#9eb0c6", fontSize: 12 }}>{t("schools.manual")}</p> : null}
      {values.length < MAX_AFFILIATIONS && (
        <AddRow>
          <AddInput
            value={draft}
            maxLength={MAX_AFFILIATION_LENGTH}
            placeholder={suggestions ? t("schools.search") : placeholder}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              }
            }}
          />
          <AddButton type="button" onClick={submit}>
            Add
          </AddButton>
        </AddRow>
      )}
      {matches.length > 0 && values.length < MAX_AFFILIATIONS && (
        <Suggestions>
          {matches.map((school) => (
            <Suggestion
              key={school}
              type="button"
              onClick={() => {
                const next = addAffiliation(values, school);
                if (next.length !== values.length) onChange(next);
                setDraft("");
              }}
            >
              {school}
            </Suggestion>
          ))}
        </Suggestions>
      )}
    </Block>
  );
}

export function AffiliationFields({
  schools,
  workplaces,
  onSchoolsChange,
  onWorkplacesChange,
  fit = false,
}: {
  schools: string[];
  workplaces: string[];
  onSchoolsChange: (next: string[]) => void;
  onWorkplacesChange: (next: string[]) => void;
  fit?: boolean;
}) {
  return (
    <Grid $fit={fit}>
      <AffiliationEditor
        label="Schools"
        icon={<SchoolIcon size={16} />}
        values={schools}
        placeholder="School name"
        suggestions={visitingFromKorea() ? KOREAN_SCHOOLS : undefined}
        onChange={onSchoolsChange}
      />
      <AffiliationEditor
        label="Workplaces"
        icon={<BuildingIcon size={16} />}
        values={workplaces}
        placeholder="Workplace name"
        onChange={onWorkplacesChange}
      />
    </Grid>
  );
}
