import styled from "styled-components";
import { formatScientific } from "../game/format-count";

const Count = styled.span`
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #1d9bf0;
  white-space: nowrap;
`;

export function SciCount({ value }: { value: number | null | undefined }) {
  return <Count>{formatScientific(Number(value) || 0)}</Count>;
}
