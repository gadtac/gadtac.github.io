import AttachLibrary from "./attach-library";
import type { AttachableProblem } from "../game/attachable-problems";

export default function AttachProblemWidget({
  onAttach,
  placement = "down",
}: {
  onAttach: (problem: AttachableProblem) => void;
  placement?: "up" | "down";
}) {
  return <AttachLibrary mode="reference" placement={placement} onPick={onAttach} />;
}
