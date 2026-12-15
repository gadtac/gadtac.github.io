import styled from "styled-components";
import { schoolMark, type SchoolGlow } from "../game/school-abbrev";

const Glow = styled.span<{ $kind: SchoolGlow }>`
  color: ${({ $kind }) => ($kind === "gifted" ? "#d7e8ff" : "#d9ffe8")};
  text-shadow:
    0 0 6px ${({ $kind }) => ($kind === "gifted" ? "rgba(80, 150, 255, 0.85)" : "rgba(70, 210, 130, 0.8)")},
    0 0 14px ${({ $kind }) => ($kind === "gifted" ? "rgba(80, 150, 255, 0.35)" : "rgba(70, 210, 130, 0.32)")};
`;

export function SchoolLabel({ name }: { name: string }) {
  const mark = schoolMark(name);
  if (!mark.kind) return <>{name}</>;
  return (
    <Glow $kind={mark.kind} title={mark.title}>
      {mark.label}
    </Glow>
  );
}
