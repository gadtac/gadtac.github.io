import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import SideMenu from "./sidemenu";
import { getUserDocument } from "../user-document";
import {
  categoryTypeLabel,
  isBanned,
  isOwner,
  isStaff,
  type GammaPerson,
} from "../game/gammas";
import { RoleTag } from "./gamma-roles";
import { RatedNickname } from "./rated-nickname";
import { usePageTitle } from "../page-title";
import {
  joinGamma,
  kickPerson,
  peopleFromDocs,
  peopleRef,
  setBanned,
  setRole,
} from "../game/gamma-people";

type GammaData = {
  name: string;
  description: string;
  categoryType: string;
  category: string;
  ownerUID: string;
  ownerNickname: string;
  official?: boolean;
};

type NamedItem = {
  id: string;
  name: string;
  description: string;
  createdAt?: string;
  createdByNickname?: string;
  createdBy?: string;
};

type GammaActivity = {
  id: string;
  kind: "article" | "chat" | "forum" | "channel";
  title: string;
  detail: string;
  authorUID: string;
  authorNickname: string;
  timestamp: string;
  href: string;
};

const Page = styled.main`
  width: min(960px, calc(100% - 48px));
  margin: 84px auto 48px;
  color: white;
`;

const Back = styled(Link)`
  color: #1d9bf0;
  text-decoration: none;
`;

const TitleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const OfficialBadge = styled.span`
  padding: 3px 8px;
  border-radius: 999px;
  background: #3a3112;
  color: #f5c518;
  font-size: 12px;
  font-weight: 800;
`;

const OfficialButton = styled.button`
  border: 1px solid #6a5a20;
  border-radius: 999px;
  padding: 4px 10px;
  background: #1a1a1a;
  color: #e6d7a2;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const Title = styled.h1`
  margin: 12px 0 8px;
  font-size: 32px;
  line-height: 1.2;
`;

const Meta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 12px;
  color: #9aa4af;
  font-size: 14px;
  line-height: 18px;
  min-height: 18px;
`;

const MetaCluster = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  line-height: 18px;
`;

const Description = styled.p`
  margin: 0 0 20px;
  line-height: 1.5;
  color: #d7dce1;
`;

const Columns = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  align-items: stretch;

  @media (max-width: 800px) {
    grid-template-columns: 1fr;
  }
`;

const Column = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #161616;
  border: 1px solid #2e2e2e;
  border-radius: 16px;
  padding: 16px;
  min-width: 0;
`;

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 36px;
`;

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 52px;
`;

const Item = styled(Link)`
  display: flex;
  align-items: center;
  box-sizing: border-box;
  min-height: 44px;
  padding: 12px;
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
  color: white;
  text-decoration: none;

  &:hover {
    border-color: #1d9bf0;
  }
`;

const Form = styled.form`
  display: grid;
  gap: 8px;
  margin-top: auto;
`;

const Input = styled.input`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #0c0c0c;
  color: white;
  font: inherit;
  box-sizing: border-box;
`;

const Button = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  background: #1d9bf0;
  color: white;
  font-weight: 700;
  cursor: pointer;
  justify-self: start;
`;

const Empty = styled.p`
  display: flex;
  align-items: center;
  box-sizing: border-box;
  margin: 0;
  min-height: 44px;
  padding: 12px;
  color: #888;
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
`;

const PeopleList = styled.div`
  display: grid;
  gap: 8px;
`;

const PersonRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
`;

const PersonName = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 120px;
  line-height: 18px;
`;

const TinyButton = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  background: #2c3e50;
  color: white;

  &.danger {
    background: #c0392b;
  }
`;

const BanNote = styled.p`
  margin: 0;
  color: #ff8a8a;
`;

const ActivityList = styled.div`
  display: grid;
  gap: 8px;
`;

const ActivityRow = styled(Link)`
  display: grid;
  gap: 4px;
  padding: 12px 14px;
  background: #1a1a1a;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
  color: white;
  text-decoration: none;

  &:hover {
    border-color: #1d9bf0;
  }
`;

const ActivityHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  font-size: 14px;
  line-height: 1.4;
`;

const ActivityKind = styled.span`
  color: #8bb8d8;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
`;

const ActivityTime = styled.span`
  margin-left: auto;
  color: #8b8b8b;
  font-size: 12px;
`;

const ActivityDetail = styled.div`
  color: #c5cdd6;
  font-size: 13px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

function previewText(value: string, max = 110) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function activityTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

function sortActivities(items: GammaActivity[]) {
  return [...items].sort((left, right) =>
    String(right.timestamp).localeCompare(String(left.timestamp))
  );
}

export default function Gamma() {
  const { gammaId } = useParams<{ gammaId: string }>();
  const navigate = useNavigate();
  const [gamma, setGamma] = useState<GammaData | null>(null);
  usePageTitle(gamma?.name);
  const [forums, setForums] = useState<NamedItem[]>([]);
  const [chats, setChats] = useState<NamedItem[]>([]);
  const [contests, setContests] = useState<Array<{ id: string; name: string; startedOn: string }>>([]);
  const [forumName, setForumName] = useState("");
  const [chatName, setChatName] = useState("");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Record<string, GammaPerson>>({});
  const [actionError, setActionError] = useState("");
  const [activities, setActivities] = useState<GammaActivity[]>([]);
  const user = auth.currentUser;
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false);

  useEffect(() => {
    const current = auth.currentUser;
    if (!current) return;
    let alive = true;
    void getUserDocument(current.uid).then((profile) => {
      const data = profile?.data();
      if (!alive) return;
      setViewerIsAdmin(data?.isAdmin === true || data?.nickname === "goto");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!gammaId) return;

    const load = async () => {
      const snapshot = await getDoc(doc(db, "gammas", gammaId));
      if (!snapshot.exists()) {
        setError("This Gamma was not found.");
        return;
      }
      setGamma(snapshot.data() as GammaData);

      const [forumSnap, chatSnap, contestSnap] = await Promise.all([
        getDocs(collection(db, "gammas", gammaId, "forums")),
        getDocs(collection(db, "gammas", gammaId, "chats")),
        getDocs(query(collection(db, "contests"), where("gammaId", "==", gammaId))),
      ]);
      setForums(
        forumSnap.docs.map((entry) => ({
          id: entry.id,
          name: entry.data().name || "Forum",
          description: entry.data().description || "",
          createdAt: entry.data().createdAt || "",
          createdByNickname: entry.data().createdByNickname || "",
          createdBy: entry.data().createdBy || "",
        }))
      );
      setChats(
        chatSnap.docs.map((entry) => ({
          id: entry.id,
          name: entry.data().name || "Chat",
          description: entry.data().description || "",
          createdAt: entry.data().createdAt || "",
          createdByNickname: entry.data().createdByNickname || "",
          createdBy: entry.data().createdBy || "",
        }))
      );
      setContests(
        contestSnap.docs.map((entry) => {
          const data = entry.data();
          const started = data.startedOn?.toDate?.() as Date | undefined;
          return {
            id: entry.id,
            name: typeof data.name === "string" ? data.name : "Contest",
            startedOn: started ? started.toLocaleString() : "",
          };
        })
      );
    };

    load().catch((loadError) => console.error("Error loading gamma:", loadError));

    const unsubscribe = onSnapshot(peopleRef(gammaId), async (snapshot) => {
      const nextPeople = peopleFromDocs(snapshot.docs);
      setPeople(nextPeople);
      const current = auth.currentUser;
      const ownerUID = (await getDoc(doc(db, "gammas", gammaId))).data()?.ownerUID;
      if (current && ownerUID === current.uid && !nextPeople[current.uid]) {
        const profile = await getUserDocument(current.uid);
        await setDoc(doc(db, "gammas", gammaId, "people", current.uid), {
          uid: current.uid,
          nickname: profile?.data()?.nickname || "user",
          role: "owner",
          banned: false,
          joinedAt: new Date().toISOString(),
        });
      }
    });
    return () => unsubscribe();
  }, [gammaId]);

  useEffect(() => {
    if (!gammaId) return;
    let cancelled = false;

    const loadActivities = async () => {
      const items: GammaActivity[] = [];

      forums.forEach((forum) => {
        if (!forum.createdAt) return;
        items.push({
          id: `forum-${forum.id}`,
          kind: "forum",
          title: forum.name,
          detail: "New forum",
          authorUID: forum.createdBy || "",
          authorNickname: forum.createdByNickname || "user",
          timestamp: forum.createdAt,
          href: `/gammas/${gammaId}/forums/${forum.id}`,
        });
      });
      chats.forEach((chat) => {
        if (!chat.createdAt) return;
        items.push({
          id: `chat-${chat.id}`,
          kind: "channel",
          title: chat.name,
          detail: "New chat",
          authorUID: chat.createdBy || "",
          authorNickname: chat.createdByNickname || "user",
          timestamp: chat.createdAt,
          href: `/gammas/${gammaId}/chats/${chat.id}`,
        });
      });

      await Promise.all([
        ...forums.map(async (forum) => {
          try {
            const snapshot = await getDocs(
              query(
                collection(db, "gammas", gammaId, "forums", forum.id, "posts"),
                orderBy("timestamp", "desc"),
                limit(8)
              )
            );
            snapshot.docs.forEach((entry) => {
              const data = entry.data();
              items.push({
                id: `article-${forum.id}-${entry.id}`,
                kind: "article",
                title: data.title || "Untitled",
                detail: `in ${forum.name}`,
                authorUID: data.authorUID || "",
                authorNickname: data.authorNickname || "user",
                timestamp: data.timestamp || "",
                href: `/gammas/${gammaId}/forums/${forum.id}/posts/${entry.id}`,
              });
            });
          } catch (loadError) {
            console.error("Error loading forum activity:", loadError);
          }
        }),
        ...chats.map(async (chat) => {
          try {
            const snapshot = await getDocs(
              query(
                collection(db, "gammas", gammaId, "chats", chat.id, "posts"),
                orderBy("timestamp", "desc"),
                limit(8)
              )
            );
            snapshot.docs.forEach((entry) => {
              const data = entry.data();
              items.push({
                id: `post-${chat.id}-${entry.id}`,
                kind: "chat",
                title: previewText(data.context || "New chat post"),
                detail: `in ${chat.name}`,
                authorUID: data.authorUID || "",
                authorNickname: data.authorNickname || "user",
                timestamp: data.timestamp || "",
                href: `/gammas/${gammaId}/chats/${chat.id}`,
              });
            });
          } catch (loadError) {
            console.error("Error loading chat activity:", loadError);
          }
        }),
      ]);

      if (!cancelled) setActivities(sortActivities(items).slice(0, 20));
    };

    loadActivities().catch((loadError) => console.error("Error loading activities:", loadError));
    return () => {
      cancelled = true;
    };
  }, [gammaId, forums, chats]);

  const addNamed = async (
    event: FormEvent,
    kind: "forums" | "chats",
    name: string,
    countField: "forumCount" | "chatCount"
  ) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user || !gammaId) {
      navigate("/login");
      return;
    }
    if (!name.trim()) return;
    if (isBanned(people, user.uid)) {
      setActionError("You are banned from this Gamma.");
      return;
    }
    if (!isStaff(people, user.uid) && user.uid !== gamma?.ownerUID) {
      setActionError("Only the owner and managers can add forums and chats.");
      return;
    }

    const profile = await getUserDocument(user.uid);
    const nickname = profile?.data()?.nickname || "user";
    const created = await addDoc(collection(db, "gammas", gammaId, kind), {
      name: name.trim(),
      description: "",
      createdBy: user.uid,
      createdByNickname: nickname,
      createdAt: new Date().toISOString(),
    });
    await updateDoc(doc(db, "gammas", gammaId), { [countField]: increment(1) });

    const item = {
      id: created.id,
      name: name.trim(),
      description: "",
      createdAt: new Date().toISOString(),
      createdByNickname: nickname,
      createdBy: user.uid,
    };
    if (kind === "forums") {
      setForums((current) => [...current, item]);
      setForumName("");
    } else {
      setChats((current) => [...current, item]);
      setChatName("");
    }
  };

  if (error) {
    return (
      <>
        <SideMenu />
        <Page>{error}</Page>
      </>
    );
  }

  if (!gamma) {
    return (
      <>
        <SideMenu />
        <Page>Loading...</Page>
      </>
    );
  }

  const myUid = user?.uid;
  const staff = isStaff(people, myUid) || myUid === gamma.ownerUID;
  const owner = isOwner(people, myUid) || myUid === gamma.ownerUID;
  const banned = isBanned(people, myUid);
  const memberList = Object.values(people).sort((left, right) => {
    const rank = (role: string) => (role === "owner" ? 0 : role === "manager" ? 1 : 2);
    return rank(left.role) - rank(right.role) || left.nickname.localeCompare(right.nickname);
  });
  const activeMembers = memberList.filter((person) => !person.banned);
  const bannedMembers = memberList.filter((person) => person.banned);

  const runAction = async (action: () => Promise<void>) => {
    setActionError("");
    try {
      await action();
    } catch (actionFailure) {
      console.error(actionFailure);
      setActionError(actionFailure instanceof Error ? actionFailure.message : "That action failed.");
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Back to="/gammas">← All Gammas</Back>
        <TitleRow>
          <Title>{gamma.name}</Title>
          {gamma.official ? <OfficialBadge>Official</OfficialBadge> : null}
          {viewerIsAdmin && gammaId ? (
            <OfficialButton
              type="button"
              onClick={() =>
                void runAction(async () => {
                  const official = !gamma.official;
                  await updateDoc(doc(db, "gammas", gammaId), { official });
                  setGamma({ ...gamma, official });
                })
              }
            >
              {gamma.official ? "Remove official mark" : "Mark as official"}
            </OfficialButton>
          ) : null}
        </TitleRow>
        <Meta>
          <MetaCluster>
            {categoryTypeLabel(gamma.categoryType)} · {gamma.category}
          </MetaCluster>
          {gamma.ownerNickname ? (
            <MetaCluster>
              · created by{" "}
              <RatedNickname uid={gamma.ownerUID} name={gamma.ownerNickname} />
              <RoleTag role="owner" />
            </MetaCluster>
          ) : null}
        </Meta>
        {gamma.description && <Description>{gamma.description}</Description>}
        <Columns>
          <Column>
            <SectionTitle>Forums</SectionTitle>
            <List>
              {forums.length === 0 && <Empty>No forums yet.</Empty>}
              {forums.map((forum) => (
                <Item key={forum.id} to={`/gammas/${gammaId}/forums/${forum.id}`}>
                  {forum.name}
                </Item>
              ))}
            </List>
            {staff && (
              <Form onSubmit={(event) => addNamed(event, "forums", forumName, "forumCount")}>
                <Input
                  value={forumName}
                  onChange={(event) => setForumName(event.target.value)}
                  placeholder="New forum name"
                />
                <Button type="submit">Add forum</Button>
              </Form>
            )}
          </Column>

          <Column>
            <SectionTitle>Gamma chats</SectionTitle>
            <List>
              {chats.length === 0 && <Empty>No chats yet.</Empty>}
              {chats.map((chat) => (
                <Item key={chat.id} to={`/gammas/${gammaId}/chats/${chat.id}`}>
                  {chat.name}
                </Item>
              ))}
            </List>
            {staff && (
              <Form onSubmit={(event) => addNamed(event, "chats", chatName, "chatCount")}>
                <Input
                  value={chatName}
                  onChange={(event) => setChatName(event.target.value)}
                  placeholder="New chat name"
                />
                <Button type="submit">Add chat</Button>
              </Form>
            )}
          </Column>
        </Columns>

        <Column style={{ marginTop: 16 }}>
          <HeaderRow>
            <SectionTitle>Gamma contests</SectionTitle>
            {staff && (
              <Button type="button" onClick={() => navigate(`/gammas/${gammaId}/create-contest`)}>
                Host contest
              </Button>
            )}
          </HeaderRow>
          <List>
            {contests.length === 0 && <Empty>No contests yet.</Empty>}
            {contests.map((contest) => (
              <Item key={contest.id} to={`/register-contest/${contest.id}`}>
                {contest.name}
                {contest.startedOn ? ` · ${contest.startedOn}` : ""}
              </Item>
            ))}
          </List>
        </Column>

        <Column style={{ marginTop: 16 }}>
          <SectionTitle>Recent activities</SectionTitle>
          <ActivityList>
            {activities.length === 0 && <Empty>No recent activity yet.</Empty>}
            {activities.map((activity) => (
              <ActivityRow key={activity.id} to={activity.href}>
                <ActivityHead>
                  <ActivityKind>
                    {activity.kind === "article"
                      ? "Forum"
                      : activity.kind === "chat"
                        ? "Chat"
                        : activity.kind === "forum"
                          ? "Forum"
                          : "Chat"}
                  </ActivityKind>
                  <RatedNickname uid={activity.authorUID} name={activity.authorNickname} />
                  <span>
                    {activity.kind === "article"
                      ? "posted"
                      : activity.kind === "chat"
                        ? "said"
                        : activity.kind === "forum"
                          ? "created forum"
                          : "created chat"}
                  </span>
                  <strong>{activity.title}</strong>
                  <ActivityTime>{activityTime(activity.timestamp)}</ActivityTime>
                </ActivityHead>
                {activity.detail && <ActivityDetail>{activity.detail}</ActivityDetail>}
              </ActivityRow>
            ))}
          </ActivityList>
        </Column>

        <Column style={{ marginTop: 16 }}>
          <HeaderRow>
            <SectionTitle>People</SectionTitle>
            {myUid && !people[myUid] && myUid !== gamma.ownerUID && (
              <Button
                type="button"
                onClick={() =>
                  runAction(async () => {
                    const profile = await getUserDocument(myUid);
                    const nickname = profile?.data()?.nickname;
                    if (!nickname) throw new Error("Set a nickname before joining.");
                    await joinGamma(gammaId!, myUid, nickname);
                  })
                }
              >
                Join this Gamma
              </Button>
            )}
          </HeaderRow>
          {banned && <BanNote>You are banned from this Gamma. You can still read, but you cannot post.</BanNote>}
          {actionError && <BanNote>{actionError}</BanNote>}
          <PeopleList>
            {activeMembers.map((person) => (
              <PersonRow key={person.uid}>
                <PersonName>
                  <RatedNickname uid={person.uid} name={person.nickname} />
                  <RoleTag role={person.role} />
                </PersonName>
                {owner && person.role === "member" && (
                  <TinyButton
                    type="button"
                    onClick={() => runAction(() => setRole(gammaId!, person.uid, "manager"))}
                  >
                    Mod
                  </TinyButton>
                )}
                {owner && person.role === "manager" && (
                  <TinyButton
                    type="button"
                    onClick={() => runAction(() => setRole(gammaId!, person.uid, "member"))}
                  >
                    Demod
                  </TinyButton>
                )}
                {staff && person.role !== "owner" && person.uid !== myUid && (
                  <>
                    <TinyButton
                      type="button"
                      className="danger"
                      onClick={() => runAction(() => kickPerson(gammaId!, person.uid))}
                    >
                      Kick
                    </TinyButton>
                    <TinyButton
                      type="button"
                      className="danger"
                      onClick={() => runAction(() => setBanned(gammaId!, person.uid, true))}
                    >
                      Ban
                    </TinyButton>
                  </>
                )}
              </PersonRow>
            ))}
          </PeopleList>
          {bannedMembers.length > 0 && staff && (
            <>
              <h3 style={{ marginTop: 16 }}>Banned</h3>
              <PeopleList>
                {bannedMembers.map((person) => (
                  <PersonRow key={person.uid}>
                    <PersonName>
                      <RatedNickname uid={person.uid} name={person.nickname} />
                    </PersonName>
                    <TinyButton
                      type="button"
                      onClick={() => runAction(() => setBanned(gammaId!, person.uid, false))}
                    >
                      Unban
                    </TinyButton>
                  </PersonRow>
                ))}
              </PeopleList>
            </>
          )}
        </Column>
      </Page>
    </>
  );
}
