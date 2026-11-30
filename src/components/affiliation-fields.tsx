import { useState, type ReactNode } from "react";
import styled from "styled-components";
import { BuildingIcon, SchoolIcon } from "./profile-icons";
import {
  MAX_AFFILIATION_LENGTH,
  MAX_AFFILIATIONS,
  addAffiliation,
  removeAffiliation,
} from "../game/profile-info";

const Grid = styled.div<{ $stacked?: boolean }>`
  display: grid;
  grid-template-columns: ${(props) => (props.$stacked ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)")};
  gap: 18px 28px;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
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
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
`;

const AddInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 999px;
  border: 1px solid #2f4361;
  background: rgba(255, 255, 255, 0.05);
  color: #f7f9fc;
  font: inherit;
  font-size: 13px;
`;

const AddButton = styled.button`
  flex-shrink: 0;
  border: 0;
  border-radius: 999px;
  padding: 7px 16px;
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
  onChange,
}: {
  label: string;
  icon: ReactNode;
  values: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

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
            {value}
            <Remove type="button" onClick={() => onChange(removeAffiliation(values, index))}>
              ×
            </Remove>
          </Chip>
        ))}
      </ChipRow>
      {values.length < MAX_AFFILIATIONS && (
        <AddRow>
          <AddInput
            value={draft}
            maxLength={MAX_AFFILIATION_LENGTH}
            placeholder={placeholder}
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
    </Block>
  );
}

export function AffiliationFields({
  schools,
  workplaces,
  onSchoolsChange,
  onWorkplacesChange,
  stacked = false,
}: {
  schools: string[];
  workplaces: string[];
  onSchoolsChange: (next: string[]) => void;
  onWorkplacesChange: (next: string[]) => void;
  stacked?: boolean;
}) {
  return (
    <Grid $stacked={stacked}>
      <AffiliationEditor
        label="Schools"
        icon={<SchoolIcon size={16} />}
        values={schools}
        placeholder="School name"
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
