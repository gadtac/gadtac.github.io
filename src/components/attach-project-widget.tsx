import { useEffect, useState } from "react";
import styled from "styled-components";
import { doc, updateDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "../firebase";
import {
  getOrCreateEditToken,
} from "../game/edit-share";
import {
  loadSavedUtterances,
  savedUtteranceMarkdown,
  type SavedUtterance,
} from "../game/saved-utterances";
import { useLanguage } from "../language";

export type AttachableProject = {
  id: string;
  title: string;
  kind: "notebook" | "list" | "spreadsheet" | "localProblem";
  linkAccess?: boolean;
};

const Wrap = styled.div`
  position: relative;
  display: inline-flex;
`;

const AttachButton = styled.button`
  padding: 8px 12px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #1e1e1e;
  color: #fff;
  font: inherit;
  cursor: pointer;
`;

const Panel = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 80;
  display: grid;
  gap: 10px;
  width: min(390px, calc(100vw - 32px));
  max-height: min(70vh, 560px);
  overflow: auto;
  padding: 12px;
  border: 1px solid #3a4a59;
  border-radius: 10px;
  background: #151c23;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  color: #e8edf2;
`;

const Tabs = styled.div`
  display: flex;
  gap: 8px;
`;

const Tab = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 8px;
  border: 1px solid #3a4a59;
  border-radius: 7px;
  background: ${({ $active }) => ($active ? "#1d5e8b" : "#1e1e1e")};
  color: #fff;
  font: inherit;
  cursor: pointer;
`;

const Entry = styled.div`
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid #303d49;
  border-radius: 8px;
  background: #10161c;
`;

const EntryTitle = styled.strong`
  overflow-wrap: anywhere;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Action = styled.button`
  padding: 6px 9px;
  border: 1px solid #405669;
  border-radius: 6px;
  background: #243746;
  color: #fff;
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: wait;
  }
`;

const MessageEntry = styled.button`
  display: grid;
  gap: 5px;
  width: 100%;
  padding: 10px;
  border: 1px solid #303d49;
  border-radius: 8px;
  background: #10161c;
  color: #e8edf2;
  text-align: left;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: #1b2a36;
  }
`;

const Muted = styled.div`
  color: #9eacb8;
  font-size: 13px;
`;

export default function AttachProjectWidget({
  user,
  projects,
  currentProjectId,
  onAttach,
}: {
  user: User;
  projects: AttachableProject[];
  currentProjectId: string | null;
  onAttach: (markdown: string) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"projects" | "saved">("projects");
  const [savedUtterances, setSavedUtterances] = useState<SavedUtterance[]>([]);
  const [savedLoadedUid, setSavedLoadedUid] = useState<string | null>(null);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || tab !== "saved" || savedLoadedUid === user.uid) return;
    let active = true;
    setLoadingSaved(true);
    loadSavedUtterances(user.uid)
      .then((items) => {
        if (!active) return;
        setSavedUtterances(items);
        setSavedLoadedUid(user.uid);
      })
      .catch((loadError: unknown) => {
        console.error("Could not load saved utterances:", loadError);
        if (active) setError(t("savedUtterances.loadError"));
      })
      .finally(() => {
        if (active) setLoadingSaved(false);
      });
    return () => {
      active = false;
    };
  }, [open, tab, savedLoadedUid, user.uid, t]);

  const attachProjectLink = async (project: AttachableProject, mode: "view" | "edit") => {
    if (mode === "edit" && !window.confirm(t("notes.editLinkWarning"))) return;
    setBusyProjectId(project.id);
    setError("");

    try {
      const collectionName = project.kind === "localProblem" ? "localProblems" : "notebooks";
      let path: string;
      if (mode === "view") {
        if (!project.linkAccess) {
          await updateDoc(doc(db, collectionName, project.id), { linkAccess: true });
        }
        path =
          project.kind === "localProblem"
            ? `/view-local-problem/${encodeURIComponent(project.id)}`
            : `/notes/${encodeURIComponent(project.id)}`;
      } else {
        const token = await getOrCreateEditToken(collectionName, project.id);
        if (project.kind === "localProblem") {
          const params = new URLSearchParams({ localProblem: project.id, edit: token });
          path = `/notes?${params.toString()}`;
        } else {
          const params = new URLSearchParams({ edit: token });
          path = `/notes/${encodeURIComponent(project.id)}?${params.toString()}`;
        }
      }

      const label = project.title.replace(/[\[\]\\]/g, "\\$&").replace(/\r?\n/g, " ");
      onAttach(`[${label}](${window.location.origin}${path})`);
      setOpen(false);
    } catch (attachError) {
      console.error("Could not attach project:", attachError);
      setError(
        attachError instanceof Error
          ? attachError.message
          : t("notes.attachError")
      );
    } finally {
      setBusyProjectId(null);
    }
  };

  const attachUtterance = (utterance: SavedUtterance) => {
    onAttach(savedUtteranceMarkdown(utterance));
    setOpen(false);
  };

  const attachableProjects = projects.filter((project) => project.id !== currentProjectId);

  return (
    <Wrap>
      <AttachButton
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((current) => !current);
          setError("");
        }}
      >
        {t("notes.attach")}
      </AttachButton>
      {open && (
        <Panel role="dialog" aria-label={t("notes.attach")}>
          <Tabs>
            <Tab
              type="button"
              $active={tab === "projects"}
              onClick={() => setTab("projects")}
            >
              {t("notes.attachProjectsTab")}
            </Tab>
            <Tab
              type="button"
              $active={tab === "saved"}
              onClick={() => setTab("saved")}
            >
              {t("notes.savedUtterancesTab")}
            </Tab>
          </Tabs>
          {error && <div role="alert" style={{ color: "#ff8a8a" }}>{error}</div>}
          {tab === "projects" ? (
            attachableProjects.length === 0 ? (
              <Muted>{t("notes.noAttachableProjects")}</Muted>
            ) : (
              attachableProjects.map((project) => (
                <Entry key={`${project.kind}:${project.id}`}>
                  <EntryTitle>{project.title || project.id}</EntryTitle>
                  <Actions>
                    <Action
                      type="button"
                      disabled={busyProjectId !== null}
                      onClick={() => void attachProjectLink(project, "view")}
                      title={t("notes.viewLinkWarning")}
                    >
                      {t("notes.attachViewLink")}
                    </Action>
                    <Action
                      type="button"
                      disabled={busyProjectId !== null}
                      onClick={() => void attachProjectLink(project, "edit")}
                    >
                      {t("notes.attachEditLink")}
                    </Action>
                  </Actions>
                </Entry>
              ))
            )
          ) : loadingSaved ? (
            <Muted>{t("common.loading")}</Muted>
          ) : savedUtterances.length === 0 ? (
            <Muted>{t("notes.noSavedUtterances")}</Muted>
          ) : (
            savedUtterances.map((utterance) => (
              <MessageEntry
                type="button"
                key={utterance.id}
                onClick={() => attachUtterance(utterance)}
              >
                <EntryTitle>
                  {utterance.author} · {utterance.sourceTitle || utterance.source}
                </EntryTitle>
                <Muted>{utterance.content.slice(0, 180)}</Muted>
              </MessageEntry>
            ))
          )}
        </Panel>
      )}
    </Wrap>
  );
}
