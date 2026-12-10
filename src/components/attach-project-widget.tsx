import type { User } from "firebase/auth";
import AttachLibrary from "./attach-library";
import { problemChatLink, type AttachableProblem } from "../game/attachable-problems";

export type AttachableProject = {
  id: string;
  title: string;
  kind: "notebook" | "list" | "spreadsheet" | "localProblem";
  linkAccess?: boolean;
};

function markdownFor(item: AttachableProblem) {
  if (item.quote) return item.quote;
  const path = problemChatLink(item);
  const label = (item.number != null ? `${item.number} ${item.title}` : item.title)
    .replace(/[\[\]\\]/g, "\\$&")
    .replace(/\r?\n/g, " ");
  return `[${label || "Link"}](${window.location.origin}${path})`;
}

export default function AttachProjectWidget({
  currentProjectId,
  onAttach,
}: {
  user: User;
  projects?: AttachableProject[];
  currentProjectId: string | null;
  onAttach: (markdown: string) => void;
}) {
  return (
    <AttachLibrary
      mode="markdown"
      appearance="toolbar"
      currentProjectId={currentProjectId}
      onPick={(item) => onAttach(markdownFor(item))}
    />
  );
}
