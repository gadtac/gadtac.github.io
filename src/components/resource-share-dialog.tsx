import { useEffect, useState, type FormEvent } from "react";
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { auth, db } from "../firebase";
import {
  copyText,
  getOrCreateEditToken,
  grantEditorAccess,
  listEditors,
  revokeEditorAccess,
  type SharedEditor,
} from "../game/edit-share";
import { getUserDocument } from "../user-document";
import { syncCourseItemAccess } from "../game/course-item-access";
import { useLanguage } from "../language";

type ShareableCollection = "courses" | "problemSets" | "notebooks" | "localProblems";

type SharedPerson = {
  uid: string;
  nickname: string;
};

type ShareGroup = {
  key: string;
  name: string;
  kind: "gamma" | "bonfire";
  memberIds: string[];
};

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 11000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.74);
`;

const Dialog = styled.section`
  width: min(520px, 100%);
  max-height: min(88vh, 720px);
  overflow: auto;
  padding: 22px;
  border: 1px solid #39434c;
  border-radius: 12px;
  background: #171b20;
  color: #e8edf2;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
`;

const Title = styled.h2`
  margin: 0;
  color: #fff;
  font-size: 21px;
`;

const ResourceTitle = styled.p`
  margin: 5px 0 0;
  color: #aab4be;
  overflow-wrap: anywhere;
`;

const CloseButton = styled.button`
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border: 1px solid #4a5661;
  border-radius: 7px;
  background: #242a30;
  color: #dce8f3;
  font: inherit;
  font-size: 20px;
  cursor: pointer;
`;

const Instruction = styled.p`
  margin: 0 0 16px;
  color: #c4ced7;
  font-size: 14px;
  line-height: 1.5;
`;

const ShareForm = styled.form`
  display: flex;
  gap: 8px;
  margin-bottom: 12px;

  @media (max-width: 460px) {
    flex-direction: column;
  }
`;

const NicknameInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid #454f59;
  border-radius: 7px;
  background: #101316;
  color: #fff;
  font: inherit;
`;

const ActionButton = styled.button`
  min-height: 40px;
  padding: 0 13px;
  border: 1px solid #78a6ce;
  border-radius: 7px;
  background: #35516a;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const SecondaryButton = styled(ActionButton)`
  border-color: #4a5661;
  background: #242a30;
`;

const SectionTitle = styled.h3`
  margin: 18px 0 8px;
  color: #e8edf2;
  font-size: 15px;
`;

const PeopleList = styled.ul`
  display: grid;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

const PersonRow = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 10px;
  border: 1px solid #303943;
  border-radius: 7px;
  background: #11161b;
`;

const PersonLink = styled(Link)`
  min-width: 0;
  overflow: hidden;
  color: #dce8f3;
  text-overflow: ellipsis;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    text-decoration: underline;
  }
`;

const RemoveButton = styled.button`
  flex: 0 0 auto;
  padding: 5px 8px;
  border: 1px solid #75464a;
  border-radius: 6px;
  background: #382326;
  color: #ffd8d8;
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const Message = styled.p<{ $error?: boolean }>`
  margin: 9px 0;
  color: ${({ $error }) => ($error ? "#ff9b9b" : "#b7d7c4")};
  font-size: 13px;
`;

const TabRow = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
`;

const TabButton = styled.button<{ $active?: boolean }>`
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid ${({ $active }) => ($active ? "#3b82f6" : "#314152")};
  background: ${({ $active }) => ($active ? "#1d4ed8" : "#141a21")};
  color: #f8fafc;
  font-weight: 800;
  cursor: pointer;
`;

export default function ResourceShareDialog({
  collectionName,
  resourceId,
  resourceTitle,
  resourcePath,
  sharedWith,
  linkAccess,
  editors,
  editLinkAccess = false,
  editorsCanManageNoticePassword = false,
  blockedViewers = [],
  blockedEditors = [],
  onEditorsChange,
  onEditLinkAccessChange,
  onEditorsCanManageNoticePasswordChange,
  onBlockedViewersChange,
  onBlockedEditorsChange,
  onSharedWithChange,
  onLinkAccessChange,
  onClose,
}: {
  collectionName: ShareableCollection;
  resourceId: string;
  resourceTitle: string;
  resourcePath: string;
  sharedWith: string[];
  linkAccess: boolean;
  editors?: SharedEditor[];
  editLinkAccess?: boolean;
  editorsCanManageNoticePassword?: boolean;
  blockedViewers?: string[];
  blockedEditors?: string[];
  onEditorsChange?: (editors: SharedEditor[]) => void;
  onEditLinkAccessChange?: (enabled: boolean) => void;
  onEditorsCanManageNoticePasswordChange?: (enabled: boolean) => void;
  onBlockedViewersChange?: (uids: string[]) => void;
  onBlockedEditorsChange?: (uids: string[]) => void;
  onSharedWithChange: (uids: string[]) => void;
  onLinkAccessChange: (enabled: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [nickname, setNickname] = useState("");
  const [people, setPeople] = useState<SharedPerson[]>([]);
  const [groups, setGroups] = useState<ShareGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [permissionTab, setPermissionTab] = useState<"editors" | "viewers">("viewers");
  const [hideEditors, setHideEditors] = useState(false);
  const [blockNickname, setBlockNickname] = useState("");
  const [blockedPeople, setBlockedPeople] = useState<SharedPerson[]>([]);
  const permissionTabs = editors !== undefined;
  const editing = permissionTabs && permissionTab === "editors";
  const shareKind =
    collectionName === "notebooks" ||
    collectionName === "localProblems" ||
    collectionName === "courses" ||
    collectionName === "problemSets"
      ? collectionName
      : null;
  const linkOpen = editing ? editLinkAccess : linkAccess;
  const sharedWithKey = sharedWith.join("|");
  const describeError = (value: unknown) => {
    const code =
      typeof value === "object" && value !== null && "code" in value
        ? String(value.code)
        : "";
    const text = value instanceof Error ? value.message : "";
    if (code === "permission-denied" || /permission|insufficient/i.test(text)) {
      return t("resourceShare.permissionDenied");
    }
    return text || t("resourceShare.saveError");
  };

  useEffect(() => {
    if (collectionName !== "courses") return;
    const ownerUID = auth.currentUser?.uid;
    if (!ownerUID) return;
    let active = true;
    void syncCourseItemAccess(ownerUID, resourceId).catch((syncError) => {
      console.error("Could not sync course item access:", syncError);
      const code =
        typeof syncError === "object" && syncError !== null && "code" in syncError
          ? String(syncError.code)
          : "";
      const text = syncError instanceof Error ? syncError.message : "";
      if (active) {
        setError(
          code === "permission-denied" || /permission|insufficient/i.test(text)
            ? t("resourceShare.permissionDenied")
            : text || t("resourceShare.saveError")
        );
      }
    });
    return () => {
      active = false;
    };
  }, [collectionName, resourceId, t]);

  useEffect(() => {
    if (!shareKind || editors === undefined) return;
    let active = true;
    void listEditors(shareKind, resourceId)
      .then(async (listed) => {
        const labeled = await Promise.all(
          listed.map(async (entry) => {
            if (entry.nickname.trim()) return entry;
            try {
              const snapshot = await getUserDocument(entry.uid);
              const value = snapshot?.data()?.nickname;
              if (typeof value === "string" && value.trim()) {
                return { uid: entry.uid, nickname: value.trim() };
              }
            } catch {
              // Keep the uid as the label.
            }
            return { uid: entry.uid, nickname: entry.uid };
          })
        );
        if (active) onEditorsChange?.(labeled);
      })
      .catch((loadError) => {
        console.error("Could not load editors:", loadError);
      });
    return () => {
      active = false;
    };
  }, [shareKind, resourceId]);

  useEffect(() => {
    let active = true;
    const loadPeople = async () => {
      setLoadingPeople(true);
      setError("");
      try {
        const users = await getDocs(collection(db, "users"));
        const loaded = sharedWith.map((uid) => {
          const profile = users.docs.find(
            (entry) => entry.id === uid || entry.data().id === uid
          );
          const value = profile?.data().nickname;
          return {
            uid,
            nickname: typeof value === "string" && value.trim() ? value.trim() : uid,
          };
        });
        if (active) setPeople(loaded);
      } catch (loadError) {
        console.error("Could not load shared resource recipients:", loadError);
        if (active) setError(t("resourceShare.loadError"));
      } finally {
        if (active) setLoadingPeople(false);
      }
    };
    void loadPeople();
    return () => {
      active = false;
    };
  }, [sharedWithKey, t]);

  const blockedKey = `${blockedEditors.join("|")}::${blockedViewers.join("|")}`;
  useEffect(() => {
    if (!permissionTabs) return;
    let active = true;
    const ids = editing ? blockedEditors : blockedViewers;
    void (async () => {
      try {
        const users = await getDocs(collection(db, "users"));
        const loaded = ids.map((uid) => {
          const profile = users.docs.find(
            (entry) => entry.id === uid || entry.data().id === uid
          );
          const value = profile?.data().nickname;
          return {
            uid,
            nickname: typeof value === "string" && value.trim() ? value.trim() : uid,
          };
        });
        if (active) setBlockedPeople(loaded);
      } catch (loadError) {
        console.error("Could not load blocked people:", loadError);
      }
    })();
    return () => {
      active = false;
    };
  }, [permissionTabs, editing, blockedKey, blockedEditors, blockedViewers]);

  useEffect(() => {
    let active = true;
    const loadGroups = async () => {
      const currentUid = auth.currentUser?.uid;
      if (!currentUid) {
        setGroups([]);
        return;
      }
      try {
        const [gammas, monoids] = await Promise.all([
          getDocs(collection(db, "gammas")),
          getDocs(
            query(
              collection(db, "monoids"),
              where("members", "array-contains", currentUid)
            )
          ),
        ]);
        const gammaGroups: Array<ShareGroup | null> = await Promise.all(
          gammas.docs.map(async (gamma) => {
            const membership = await getDoc(
              doc(db, "gammas", gamma.id, "people", currentUid)
            );
            if (!membership.exists() || membership.data().banned === true) return null;
            const members = await getDocs(
              collection(db, "gammas", gamma.id, "people")
            );
            return {
              key: `gamma:${gamma.id}`,
              name: `Gamma · ${String(gamma.data().name ?? gamma.id)}`,
              kind: "gamma" as const,
              memberIds: members.docs
                .filter((member) => member.data().banned !== true)
                .map((member) => member.id),
            };
          })
        );
        const bonfireGroups: ShareGroup[] = monoids.docs
          .filter((entry) => entry.data().dm !== true)
          .map((entry) => {
            const members: unknown = entry.data().members;
            return {
              key: `bonfire:${entry.id}`,
              name: `Bonfire · ${String(entry.data().name ?? entry.id)}`,
              kind: "bonfire",
              memberIds: Array.isArray(members)
                ? members.filter((uid: unknown): uid is string => typeof uid === "string")
                : [],
            };
          });
        if (active) {
          setGroups(
            [...gammaGroups.filter((group): group is ShareGroup => group !== null), ...bonfireGroups]
              .sort((left, right) => left.name.localeCompare(right.name))
          );
        }
      } catch (loadError) {
        console.error("Could not load groups for bulk sharing:", loadError);
        if (active) setError(t("resourceShare.groupsLoadError"));
      }
    };
    void loadGroups();
    return () => {
      active = false;
    };
  }, [t]);

  const replaceEditors = (next: SharedEditor[]) => {
    onEditorsChange?.(next);
  };

  const editorNickname = async (uid: string) => {
    try {
      const snapshot = await getUserDocument(uid);
      const value = snapshot?.data()?.nickname;
      if (typeof value === "string" && value.trim()) return value.trim();
    } catch {
      // The uid is still a usable label.
    }
    return uid;
  };

  const updateEditorList = async (uids: string[], add: boolean) => {
    if (!shareKind || !editors) return;
    if (add) {
      const granted = await Promise.all(
        uids
          .filter((uid) => !editors.some((entry) => entry.uid === uid))
          .map(async (uid) => {
            const nickname = await editorNickname(uid);
            await grantEditorAccess(shareKind, resourceId, uid, nickname);
            return { uid, nickname };
          })
      );
      replaceEditors([...granted, ...editors]);
      return;
    }
    await Promise.all(
      uids
        .filter((uid) => editors.some((entry) => entry.uid === uid))
        .map((uid) => revokeEditorAccess(shareKind, resourceId, uid))
    );
    replaceEditors(editors.filter((entry) => !uids.includes(entry.uid)));
  };

  const updateAccessList = async (uids: string[], add: boolean) => {
    if (collectionName === "courses" || collectionName === "problemSets") {
      if (collectionName === "courses") {
        const ownerUID = auth.currentUser?.uid;
        if (!ownerUID) throw new Error("You must be signed in to share this course.");
        const nextSharedWith = add
          ? Array.from(new Set([...sharedWith, ...uids]))
          : sharedWith.filter((uid) => !uids.includes(uid));
        await syncCourseItemAccess(ownerUID, resourceId, [], {
          sharedWith: nextSharedWith,
        });
      } else {
        await updateDoc(doc(db, collectionName, resourceId), {
          sharedWith: add ? arrayUnion(...uids) : arrayRemove(...uids),
        });
      }
    } else {
      await updateDoc(doc(db, collectionName, resourceId), {
        readers: add ? arrayUnion(...uids) : arrayRemove(...uids),
      });
    }
    onSharedWithChange(
      add
        ? Array.from(new Set([...sharedWith, ...uids]))
        : sharedWith.filter((uid) => !uids.includes(uid))
    );
  };

  const changeGroupAccess = async (add: boolean) => {
    const group = groups.find((candidate) => candidate.key === selectedGroup);
    if (!group || working) return;
    const currentUid = auth.currentUser?.uid;
    const currentIds = editing ? (editors ?? []).map((entry) => entry.uid) : sharedWith;
    const members = group.memberIds.filter(
      (uid) =>
        uid !== currentUid &&
        (add ? !currentIds.includes(uid) : currentIds.includes(uid))
    );
    if (members.length === 0) {
      setMessage(t(add ? "resourceShare.noNewGroupMembers" : "resourceShare.noGroupMembers"));
      return;
    }
    setWorking(true);
    setError("");
    setMessage("");
    try {
      if (editing) await updateEditorList(members, add);
      else await updateAccessList(members, add);
      setMessage(
        t(add ? "resourceShare.groupMembersAdded" : "resourceShare.groupMembersRemoved", {
          count: members.length,
        })
      );
    } catch (groupError) {
      console.error("Could not update group sharing access:", groupError);
      setError(describeError(groupError));
    } finally {
      setWorking(false);
    }
  };

  const grantAccess = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedNickname = nickname.trim();
    if (!requestedNickname || working) return;

    setWorking(true);
    setError("");
    setMessage("");
    try {
      const users = await getDocs(collection(db, "users"));
      const matchingDocs = users.docs.filter(
        (entry) => entry.data().nickname === requestedNickname
      );
      if (matchingDocs.length === 0) {
        setError(t("resourceShare.userNotFound"));
        return;
      }
      if (matchingDocs.length > 1) {
        throw new Error("More than one account has this nickname.");
      }
      const profile = matchingDocs[0];
      const profileData = profile.data();
      const uid = typeof profileData.id === "string" ? profileData.id : profile.id;
      if (!uid || uid === auth.currentUser?.uid) {
        setError(t("resourceShare.self"));
        return;
      }
      const currentIds = editing ? (editors ?? []).map((entry) => entry.uid) : sharedWith;
      if (currentIds.includes(uid)) {
        setMessage(t("resourceShare.alreadyShared"));
        return;
      }

      if (editing) await updateEditorList([uid], true);
      else await updateAccessList([uid], true);
      setNickname("");
      setMessage(t("resourceShare.accessGranted"));
    } catch (shareError) {
      console.error("Could not grant private resource access:", shareError);
      setError(describeError(shareError));
    } finally {
      setWorking(false);
    }
  };

  const changeBlock = async (uid: string, add: boolean, knownNickname?: string) => {
    const current = editing ? blockedEditors : blockedViewers;
    const next = add
      ? Array.from(new Set([...current, uid]))
      : current.filter((id) => id !== uid);
    await updateDoc(doc(db, collectionName, resourceId), {
      [editing ? "blockedEditors" : "blockedViewers"]: next,
    });
    if (editing) onBlockedEditorsChange?.(next);
    else onBlockedViewersChange?.(next);
    if (add) {
      const label = knownNickname || (await editorNickname(uid));
      setBlockedPeople((people) => [{ uid, nickname: label }, ...people.filter((person) => person.uid !== uid)]);
    } else {
      setBlockedPeople((people) => people.filter((person) => person.uid !== uid));
    }
  };

  const blockPerson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedNickname = blockNickname.trim();
    if (!requestedNickname || working) return;
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const users = await getDocs(collection(db, "users"));
      const matchingDocs = users.docs.filter(
        (entry) => entry.data().nickname === requestedNickname
      );
      if (matchingDocs.length === 0) {
        setError(t("resourceShare.userNotFound"));
        return;
      }
      if (matchingDocs.length > 1) {
        throw new Error("More than one account has this nickname.");
      }
      const profile = matchingDocs[0];
      const profileData = profile.data();
      const uid = typeof profileData.id === "string" ? profileData.id : profile.id;
      if (!uid || uid === auth.currentUser?.uid) {
        setError(t("resourceShare.self"));
        return;
      }
      const current = editing ? blockedEditors : blockedViewers;
      if (current.includes(uid)) {
        setMessage(t("notes.alreadyBlocked"));
        return;
      }
      const label = typeof profileData.nickname === "string" ? profileData.nickname : requestedNickname;
      await changeBlock(uid, true, label);
      setBlockNickname("");
      setMessage(t("notes.userBlocked"));
    } catch (blockError) {
      console.error("Could not block this person:", blockError);
      setError(describeError(blockError));
    } finally {
      setWorking(false);
    }
  };

  const revokeAccess = async (uid: string) => {
    if (working) return;
    setWorking(true);
    setError("");
    setMessage("");
    try {
      if (editing) await updateEditorList([uid], false);
      else await updateAccessList([uid], false);
      setMessage(t("resourceShare.accessRevoked"));
    } catch (revokeError) {
      console.error("Could not revoke private resource access:", revokeError);
      setError(describeError(revokeError));
    } finally {
      setWorking(false);
    }
  };

  const copyLink = async () => {
    setError("");
    setMessage("");
    setWorking(true);
    try {
      if (editing && shareKind) {
        const token = await getOrCreateEditToken(shareKind, resourceId);
        const joiner = resourcePath.includes("?") ? "&" : "?";
        await copyText(`${window.location.origin}${resourcePath}${joiner}edit=${token}`);
        setMessage(t("notes.copiedEditLink"));
        return;
      }
      if (!linkAccess) {
        if (collectionName === "courses") {
          const ownerUID = auth.currentUser?.uid;
          if (!ownerUID) throw new Error("You must be signed in to share this course.");
          await syncCourseItemAccess(ownerUID, resourceId, [], { linkAccess: true });
        } else {
          await updateDoc(doc(db, collectionName, resourceId), { linkAccess: true });
        }
        onLinkAccessChange(true);
      }
      await copyText(`${window.location.origin}${resourcePath}`);
      setMessage(
        t(linkAccess ? "resourceShare.linkCopied" : "resourceShare.linkAccessEnabled")
      );
    } catch (copyError) {
      console.error("Could not copy private resource link:", copyError);
      setError(describeError(copyError));
    } finally {
      setWorking(false);
    }
  };

  const toggleLinkAccess = async () => {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      if (editing) {
        await updateDoc(doc(db, collectionName, resourceId), {
          editLinkAccess: !editLinkAccess,
        });
        onEditLinkAccessChange?.(!editLinkAccess);
        setMessage(
          t(editLinkAccess ? "resourceShare.linkAccessDisabled" : "resourceShare.linkAccessEnabled")
        );
        return;
      }
      if (collectionName === "courses") {
        const ownerUID = auth.currentUser?.uid;
        if (!ownerUID) throw new Error("You must be signed in to share this course.");
        await syncCourseItemAccess(ownerUID, resourceId, [], {
          linkAccess: !linkAccess,
        });
      } else {
        await updateDoc(doc(db, collectionName, resourceId), {
          linkAccess: !linkAccess,
        });
      }
      onLinkAccessChange(!linkAccess);
      setMessage(
        t(linkAccess ? "resourceShare.linkAccessDisabled" : "resourceShare.linkAccessEnabled")
      );
    } catch (linkError) {
      console.error("Could not update link access:", linkError);
      setError(describeError(linkError));
    } finally {
      setWorking(false);
    }
  };

  const editorIds = new Set((editors ?? []).map((entry) => entry.uid));
  const viewerRows = [
    ...people,
    ...(editors ?? [])
      .filter((entry) => !people.some((person) => person.uid === entry.uid))
      .map((entry) => ({ uid: entry.uid, nickname: entry.nickname || entry.uid })),
  ].filter((person) => !(hideEditors && editorIds.has(person.uid)));
  const accessRows = editing
    ? (editors ?? []).map((entry) => ({
        uid: entry.uid,
        nickname: entry.nickname || entry.uid,
        canRevoke: true,
      }))
    : viewerRows.map((person) => ({
        ...person,
        canRevoke: sharedWith.includes(person.uid),
      }));
  const listLoading = editing ? false : loadingPeople;

  return (
    <Backdrop>
      <Dialog aria-labelledby="resource-share-title" aria-modal="true" role="dialog">
        <Header>
          <div>
            <Title id="resource-share-title">
              {permissionTabs ? t("notes.manageEditors") : t("resourceShare.title")}
            </Title>
            <ResourceTitle>{resourceTitle}</ResourceTitle>
          </div>
          <CloseButton type="button" aria-label={t("resourceShare.close")} onClick={onClose}>
            ×
          </CloseButton>
        </Header>
        {permissionTabs ? (
          <TabRow>
            <TabButton
              type="button"
              $active={permissionTab === "editors"}
              onClick={() => {
                setPermissionTab("editors");
                setNickname("");
                setBlockNickname("");
                setError("");
                setMessage("");
              }}
            >
              {t("notes.permissionEditors")}
            </TabButton>
            <TabButton
              type="button"
              $active={permissionTab === "viewers"}
              onClick={() => {
                setPermissionTab("viewers");
                setNickname("");
                setBlockNickname("");
                setError("");
                setMessage("");
              }}
            >
              {t("notes.permissionViewers")}
            </TabButton>
          </TabRow>
        ) : (
          <Instruction>{t("resourceShare.instruction")}</Instruction>
        )}
        <ShareForm onSubmit={(event) => void grantAccess(event)}>
          <NicknameInput
            aria-label={t("resourceShare.nickname")}
            placeholder={t("resourceShare.nickname")}
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            autoComplete="off"
          />
          <ActionButton type="submit" disabled={working || !nickname.trim()}>
            {working ? t("resourceShare.working") : t("resourceShare.grant")}
          </ActionButton>
        </ShareForm>
        <SecondaryButton type="button" onClick={() => void copyLink()} disabled={working}>
          {t("resourceShare.copyLink")}
        </SecondaryButton>
        <SectionTitle>{t("resourceShare.linkAccess")}</SectionTitle>
        <Instruction>{t("resourceShare.linkAccessHelp")}</Instruction>
        <SecondaryButton
          type="button"
          onClick={() => void toggleLinkAccess()}
          disabled={working}
        >
          {t(linkOpen ? "resourceShare.disableLinkAccess" : "resourceShare.enableLinkAccess")}
        </SecondaryButton>
        {linkOpen && (
          <SecondaryButton
            type="button"
            onClick={() => void copyLink()}
            disabled={working}
            style={{ marginLeft: 8 }}
          >
            {t("resourceShare.copyLink")}
          </SecondaryButton>
        )}
        {editing && onEditorsCanManageNoticePasswordChange ? (
          <SecondaryButton
            type="button"
            disabled={working}
            style={{ marginTop: 8 }}
            onClick={() => {
              void (async () => {
                setWorking(true);
                setError("");
                setMessage("");
                const next = !editorsCanManageNoticePassword;
                try {
                  await updateDoc(doc(db, collectionName, resourceId), {
                    editorsCanManageNoticePassword: next,
                  });
                  onEditorsCanManageNoticePasswordChange?.(next);
                  setMessage(
                    t(next ? "notes.allowEditorPassword" : "notes.denyEditorPassword"),
                  );
                } catch (passwordAccessError) {
                  console.error("Could not update editor password access:", passwordAccessError);
                  setError(describeError(passwordAccessError));
                } finally {
                  setWorking(false);
                }
              })();
            }}
          >
            {t(
              editorsCanManageNoticePassword
                ? "notes.denyEditorPassword"
                : "notes.allowEditorPassword",
            )}
          </SecondaryButton>
        ) : null}
        {error && <Message $error role="alert">{error}</Message>}
        {message && <Message role="status">{message}</Message>}
        <SectionTitle>{t("resourceShare.bulkGroups")}</SectionTitle>
        <Instruction>{t("resourceShare.bulkGroupsHelp")}</Instruction>
        <ShareForm>
          <NicknameInput
            as="select"
            aria-label={t("resourceShare.selectGroup")}
            value={selectedGroup}
            onChange={(event) => setSelectedGroup(event.target.value)}
          >
            <option value="">{t("resourceShare.selectGroup")}</option>
            {groups.map((group) => (
              <option key={group.key} value={group.key}>{group.name}</option>
            ))}
          </NicknameInput>
          <ActionButton
            type="button"
            disabled={working || !selectedGroup}
            onClick={() => void changeGroupAccess(true)}
          >
            {t("resourceShare.addGroup")}
          </ActionButton>
          <RemoveButton
            type="button"
            disabled={working || !selectedGroup}
            onClick={() => void changeGroupAccess(false)}
          >
            {t("resourceShare.removeGroup")}
          </RemoveButton>
        </ShareForm>
        <SectionTitle>{t("resourceShare.sharedWith")}</SectionTitle>
        {permissionTabs && !editing ? (
          <SecondaryButton type="button" onClick={() => setHideEditors((current) => !current)}>
            {t(hideEditors ? "notes.showEditorViewers" : "notes.hideEditorViewers")}
          </SecondaryButton>
        ) : null}
        {listLoading ? (
          <Message>{t("common.loading")}</Message>
        ) : accessRows.length === 0 ? (
          <Message>{t("resourceShare.noRecipients")}</Message>
        ) : (
          <PeopleList>
            {accessRows.map((person) => (
              <PersonRow key={person.uid}>
                <PersonLink to={`/profile/${encodeURIComponent(person.uid)}`}>
                  {person.nickname}
                </PersonLink>
                {person.canRevoke ? (
                  <RemoveButton
                    type="button"
                    disabled={working}
                    onClick={() => void revokeAccess(person.uid)}
                  >
                    {t("resourceShare.revoke")}
                  </RemoveButton>
                ) : null}
              </PersonRow>
            ))}
          </PeopleList>
        )}
        {permissionTabs ? (
          <>
            <SectionTitle>{t("notes.blocked")}</SectionTitle>
            <Instruction>
              {t(editing ? "notes.blockEditorsHelp" : "notes.blockViewersHelp")}
            </Instruction>
            <ShareForm onSubmit={(event) => void blockPerson(event)}>
              <NicknameInput
                aria-label={t("resourceShare.nickname")}
                placeholder={t("resourceShare.nickname")}
                value={blockNickname}
                onChange={(event) => setBlockNickname(event.target.value)}
                autoComplete="off"
              />
              <RemoveButton type="submit" disabled={working || !blockNickname.trim()}>
                {t("notes.block")}
              </RemoveButton>
            </ShareForm>
            {blockedPeople.length === 0 ? (
              <Message>{t("notes.noBlocked")}</Message>
            ) : (
              <PeopleList>
                {blockedPeople.map((person) => (
                  <PersonRow key={person.uid}>
                    <PersonLink to={`/profile/${encodeURIComponent(person.uid)}`}>
                      {person.nickname}
                    </PersonLink>
                    <SecondaryButton
                      type="button"
                      disabled={working}
                      onClick={() => {
                        void (async () => {
                          setWorking(true);
                          setError("");
                          setMessage("");
                          try {
                            await changeBlock(person.uid, false);
                            setMessage(t("notes.blockRemoved"));
                          } catch (unblockError) {
                            console.error("Could not remove block:", unblockError);
                            setError(describeError(unblockError));
                          } finally {
                            setWorking(false);
                          }
                        })();
                      }}
                    >
                      {t("notes.unblock")}
                    </SecondaryButton>
                  </PersonRow>
                ))}
              </PeopleList>
            )}
          </>
        ) : null}
      </Dialog>
    </Backdrop>
  );
}
