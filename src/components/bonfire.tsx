
import { Link, useNavigate } from "react-router-dom";
import styled, { keyframes } from "styled-components";
import { useEffect, useState } from "react";
import { auth, db } from "../firebase";
import { findUserDocByIdentifier, userUidFromDoc } from "../game/find-user";
import { openOrCreateDirectMessage } from "../game/direct-message";
import { nicknameFromUserData } from "../game/user-label";
import { useLanguage } from "../language";
import { RatedNickname } from "./rated-nickname";
import {
  collection,
  query,
  where,
  writeBatch,
  getDocs,
  serverTimestamp,
  updateDoc,
  arrayUnion,
  arrayRemove,
  doc,
} from "firebase/firestore";
import SideMenu from "./sidemenu";
import { getUserDocument as resolveUserDocument } from "../user-document";

// ============================================================
// Types
// ============================================================

interface Friend {
  id: string;
  email: string;
  nickname: string;
  pending?: boolean;
  incoming?: boolean;
}

interface DM {
  id: string;
  name: string;
  members: string[];
  dm: boolean;
  createdAt: any;
}

interface Monoid {
  id: string;
  name: string;
  members: string[];
  dm?: boolean;
  createdAt?: any;
}

// ============================================================
// Animations
// ============================================================

const shake = keyframes`
  10%, 90% {
    transform: translateX(-1px);
  }

  20%, 80% {
    transform: translateX(2px);
  }

  30%, 50%, 70% {
    transform: translateX(-4px);
  }

  40%, 60% {
    transform: translateX(4px);
  }
`;

// ============================================================
// Styled Components
// ============================================================

const PurpleButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 16px;
  background-color: #6a0dad;
  color: white;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;

  &:hover {
    background-color: #5a009d;
  }
`;

const BlueButton = styled.button`
  padding: 10px 16px;
  background-color: rgb(0, 51, 127);
  color: white;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background-color: rgb(0, 37, 111);
  }
`;

const ErrorMessage = styled.div`
  color: tomato;
  background-color: #fff5f5;
  padding: 10px;
  margin-top: 10px;
  border-radius: 5px;
  animation: ${shake} 0.3s linear;
`;

const SuccessMessage = styled.div`
  color: white;
  background-color: #333;
  padding: 10px;
  margin-top: 10px;
  border-radius: 5px;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Wrapper = styled.div`
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 20px;
  width: min(1280px, calc(100% - 40px));
  min-height: calc(100vh - 96px);
  margin: 0 auto;
  padding: 88px 0 24px;
  box-sizing: border-box;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    padding-right: 56px;
  }
`;

const MainPanel = styled.section`
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
`;

const PanelCard = styled.div`
  padding: 18px;
  background: #12181f;
  border: 1px solid #2c3a48;
  border-radius: 16px;
`;

const PanelTitle = styled.h2`
  margin: 0 0 14px;
  color: #fff;
  font-size: 18px;
`;

const ContextMenu = styled.div`
  position: fixed;
  background-color: #333;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  z-index: 3000;
  min-width: 180px;
  overflow: hidden;
`;

const ContextMenuItem = styled.div<{ danger?: boolean }>`
  padding: 10px 15px;
  color: ${(props) => (props.danger ? "#ff6b6b" : "white")};
  cursor: pointer;

  &:hover {
    background-color: #444;
  }
`;

const FriendItemContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #2e2e2e;
  border-radius: 8px;
  padding: 10px 15px;
  margin: 8px 0;
  color: white;
  cursor: pointer;
  transition: background-color 0.2s;
  position: relative;

  &:hover {
    background-color: #3e3e3e;
  }
`;

const FriendName = styled.div`
  flex-grow: 1;
  font-weight: 600;
`;

const PendingBadge = styled.span`
  color: #aaa;
  font-size: 12px;
  margin-left: 8px;
`;

const MessageButton = styled.button`
  background: none;
  border: none;
  color: white;
  cursor: pointer;
  padding: 5px;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    color: #1d9bf0;
  }

  &:disabled {
    color: #666;
    cursor: not-allowed;
  }
`;

const CenterBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const StyledInput = styled.input`
  width: 100%;
  padding: 10px;
  box-sizing: border-box;
  background-color: #333;
  color: white;
  border: none;
  font-size: 16px;

  &:focus {
    outline: none;
  }
`;

const StyledButton = styled.button`
  padding: 10px 20px;
  background-color: #333;
  color: white;
  border: none;
  width: 100%;
  border-radius: 85px;
  font-size: 16px;
  cursor: pointer;
  margin-top: 10px;

  &:hover {
    background-color: #444;
  }

  &:disabled {
    background-color: #222;
    color: #777;
    cursor: not-allowed;
  }
`;

const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 2000;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 40px;
`;

const ModalContent = styled.div`
  background: #222;
  padding: 30px;
  border-radius: 20px;
  width: 100%;
  max-width: 400px;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow:
    0 10px 25px rgba(0, 0, 0, 0.4),
    0 0 0 1px rgba(255, 255, 255, 0.05);
  text-align: center;
  backdrop-filter: blur(5px);
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: calc(100vh - 120px);
  background-color: #004430;
  color: white;
  padding: 20px;
  overflow-y: auto;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(0, 255, 128, 0.18);
`;

const SidebarActions = styled.div`
  display: grid;
  gap: 8px;
  margin-top: auto;
`;

const SidebarTitle = styled.h3`
  margin-bottom: 20px;
  font-size: 18px;
  text-align: center;
`;

const MonoidItem = styled.div`
  padding: 10px;
  margin-bottom: 10px;
  background-color: #003322;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 0.2s ease-in-out;

  &:hover {
    background-color: #002211;
  }
`;

const NoMonoidsMessage = styled.p`
  text-align: center;
  color: #aaa;
`;

const FriendsModal = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 280px;
  max-height: calc(100vh - 280px);
`;

const FriendsModalHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
`;

const FriendsModalTitle = styled.h3`
  margin: 0;
  color: white;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: white;
  cursor: pointer;
  font-size: 20px;
`;

const SearchInput = styled.input`
  width: 100%;
  box-sizing: border-box;
  padding: 8px;
  margin-bottom: 15px;
  border-radius: 5px;
  border: none;
  background-color: #333;
  color: white;
`;

const FriendsListContainer = styled.div`
  overflow-y: auto;
  flex-grow: 1;
`;

const FriendsButton = styled.button`
  display: none;
`;

const PendingActions = styled.div`
  display: flex;
  gap: 5px;
  margin-left: 8px;
`;

const SmallButton = styled.button`
  border: none;
  border-radius: 6px;
  padding: 5px 8px;
  cursor: pointer;
  color: white;
  background: #333;

  &:hover {
    background: #444;
  }
`;

const AcceptButton = styled(SmallButton)`
  background: #087f5b;

  &:hover {
    background: #099268;
  }
`;

const RejectButton = styled(SmallButton)`
  background: #7f1d1d;

  &:hover {
    background: #991b1b;
  }
`;

const EmptyText = styled.p`
  color: #aaa;
  text-align: center;
`;

const LoadingText = styled.p`
  color: #aaa;
  text-align: center;
`;

// ============================================================
// Component
// ============================================================

export default function Bonfire() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const user = auth.currentUser;

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [friends, setFriends] = useState<Friend[]>([]);
  const [monoids, setMonoids] = useState<Monoid[]>([]);
  const [coinCount, setCoinCount] = useState<number | null>(null);

  const [showFriendsModal, setShowFriendsModal] = useState(true);
  const [showMonoidModal, setShowMonoidModal] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<{
    [key: string]: boolean;
  }>({});

  const [loadingFriends, setLoadingFriends] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);

  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    friendId: string;
    friendNickname: string;
  }>({
    visible: false,
    x: 0,
    y: 0,
    friendId: "",
    friendNickname: "",
  });

  // ============================================================
  // Utility: Get current user's Firestore document
  // ============================================================

  const getUserDocument = async (uid: string) => {
    const snapshot = await resolveUserDocument(uid);

    if (!snapshot) {
      throw new Error("User document not found.");
    }

    return snapshot;
  };

  // ============================================================
  // Utility: Get user by UID
  // ============================================================

  const getUserById = async (uid: string) => {
    return resolveUserDocument(uid);
  };

  // ============================================================
  // Context Menu
  // ============================================================

  const closeContextMenu = () => {
    setContextMenu({
      visible: false,
      x: 0,
      y: 0,
      friendId: "",
      friendNickname: "",
    });
  };

  const handleRightClick = (
    e: React.MouseEvent,
    friendId: string,
    friendNickname: string
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const menuWidth = 180;
    const menuItemHeight = 42;
    const menuHeight = menuItemHeight * 3;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = e.clientX;
    let top = e.clientY;

    if (left + menuWidth > viewportWidth) {
      left = viewportWidth - menuWidth - 5;
    }

    if (top + menuHeight > viewportHeight) {
      top = viewportHeight - menuHeight - 5;
    }

    left = Math.max(5, left);
    top = Math.max(5, top);

    setContextMenu({
      visible: true,
      x: left,
      y: top,
      friendId,
      friendNickname,
    });
  };

  useEffect(() => {
    const handleClickOutside = () => {
      closeContextMenu();
    };

    document.addEventListener("click", handleClickOutside);

    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, []);

  // ============================================================
  // Load coin count
  // ============================================================

  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;

      try {
        const userDoc = await getUserDocument(user.uid);
        const userData = userDoc.data();

        setCoinCount(
          typeof userData?.coins === "number"
            ? userData.coins
            : 0
        );
      } catch (error) {
        console.error("Error fetching coin count:", error);
        setCoinCount(0);
      }
    };

    fetchCoinCount();
  }, [user]);

  // ============================================================
  // Fetch Friends + Pending Requests
  // ============================================================

  const fetchFriends = async () => {
    if (!user) return;

    setLoadingFriends(true);

    try {
      const userDoc = await getUserDocument(user.uid);
      const userData = userDoc.data();

      const friendIds: string[] = Array.isArray(userData?.friends)
        ? userData.friends
        : [];

      const friendsMap = new Map<string, Friend>();

      // --------------------------------------------------------
      // Existing friends
      // --------------------------------------------------------

      await Promise.all(
        friendIds.map(async (friendUid) => {
          const friendDoc = await getUserById(friendUid);

          if (!friendDoc) return;

          const friendData = friendDoc.data();

          friendsMap.set(friendUid, {
            id: friendUid,
            email: friendData?.email || "",
            nickname: nicknameFromUserData(friendData),
            pending: false,
          });
        })
      );

      const outgoingRequestIds: string[] = Array.isArray(
        userData?.sentFriendRequests
      )
        ? userData.sentFriendRequests
        : [];

      const incomingRequestIds: string[] = Array.isArray(
        userData?.acceptedFriendRequests
      )
        ? userData.acceptedFriendRequests
        : [];

      await Promise.all(
        outgoingRequestIds.map(async (otherId) => {
          if (!otherId || friendsMap.has(otherId)) return;

          const otherUserDoc = await getUserById(otherId);
          if (!otherUserDoc) return;

          const otherUserData = otherUserDoc.data();

          friendsMap.set(otherId, {
            id: otherId,
            email: otherUserData?.email || "",
            nickname: nicknameFromUserData(otherUserData),
            pending: true,
            incoming: false,
          });
        })
      );

      await Promise.all(
        incomingRequestIds.map(async (otherId) => {
          if (!otherId || friendsMap.has(otherId)) return;

          const otherUserDoc = await getUserById(otherId);
          if (!otherUserDoc) return;

          const otherUserData = otherUserDoc.data();

          friendsMap.set(otherId, {
            id: otherId,
            email: otherUserData?.email || "",
            nickname: nicknameFromUserData(otherUserData),
            pending: true,
            incoming: true,
          });
        })
      );

      setFriends(Array.from(friendsMap.values()));
    } catch (error) {
      console.error("Error fetching friends:", error);
      setError("Could not load friends.");
    } finally {
      setLoadingFriends(false);
    }
  };

  // ============================================================
  // Fetch Monoids
  // ============================================================

  const fetchMonoids = async () => {
    if (!user) return;

    try {
      const monoidsRef = collection(db, "monoids");

      const q = query(
        monoidsRef,
        where("members", "array-contains", user.uid)
      );

      const snapshot = await getDocs(q);

      // Filtering by `dm` here avoids requiring a composite Firestore index.
      const monoidList: Monoid[] = snapshot.docs
        .filter((item) => item.data().dm !== true)
        .map((item) => ({
          id: item.id,
          ...item.data(),
        })) as Monoid[];

      setMonoids(monoidList);
    } catch (error) {
      console.error("Error fetching monoids:", error);
    }
  };

  // ============================================================
  // Initial Load
  // ============================================================

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }

    fetchFriends();
    fetchMonoids();
  }, [user, navigate]);

  // ============================================================
  // Send Friend Request
  // ============================================================

  const sendFriendRequest = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    setError("");
    setSuccessMessage("");

    if (!user) {
      setError("You must be logged in to send a friend request.");
      return;
    }

    if (sendingRequest) return;

    const identifier = email.trim();

    if (!identifier) {
      setError("Please enter an email or nickname.");
      return;
    }

    if (
      user.email &&
      identifier.includes("@") &&
      identifier.toLowerCase() === user.email.toLowerCase()
    ) {
      setError("You cannot send a friend request to yourself.");
      return;
    }

    setSendingRequest(true);

    try {
      const targetDoc = await findUserDocByIdentifier(identifier);

      if (!targetDoc) {
        setError("That user is not registered, try again.");
        return;
      }

      const targetData = targetDoc.data();
      const targetUserUID = userUidFromDoc(targetDoc);

      if (!targetUserUID) {
        setError("The target user has an invalid account.");
        return;
      }

      if (targetUserUID === user.uid) {
        setError("You cannot send a friend request to yourself.");
        return;
      }

      // Get current user
      const currentUserDoc = await getUserDocument(user.uid);
      const currentUserData = currentUserDoc.data();

      const currentFriends: string[] =
        Array.isArray(currentUserData?.friends)
          ? currentUserData.friends
          : [];

      const currentBlocked: string[] =
        Array.isArray(currentUserData?.blocked)
          ? currentUserData.blocked
          : [];

      // Check blocked user
      if (currentBlocked.includes(targetUserUID)) {
        setError("You have blocked this user.");
        return;
      }

      // Check if already friends
      if (currentFriends.includes(targetUserUID)) {
        setError("You are already friends with this user.");
        return;
      }

      // Get target user blocked list
      const targetBlocked: string[] =
        Array.isArray(targetData?.blocked)
          ? targetData.blocked
          : [];

      if (targetBlocked.includes(user.uid)) {
        setError("You cannot send a request to this user.");
        return;
      }

      const currentSentRequests: string[] = Array.isArray(
        currentUserData?.sentFriendRequests
      )
        ? currentUserData.sentFriendRequests
        : [];

      const targetIncomingRequests: string[] = Array.isArray(
        targetData?.acceptedFriendRequests
      )
        ? targetData.acceptedFriendRequests
        : [];

      if (currentSentRequests.includes(targetUserUID)) {
        setError("You have already sent a friend request to this user.");
        return;
      }

      if (targetIncomingRequests.includes(user.uid)) {
        setError(
          "This user has already sent you a friend request. Accept it instead."
        );
        return;
      }

      const currentUserRef = doc(db, "users", currentUserDoc.id);
      const targetUserRef = doc(db, "users", targetDoc.id);

      await updateDoc(currentUserRef, {
        sentFriendRequests: arrayUnion(targetUserUID),
      });

      await updateDoc(targetUserRef, {
        acceptedFriendRequests: arrayUnion(user.uid),
        notifications: arrayUnion({
  id: `${user.uid}-${Date.now()}`,
  message: `${currentUserData?.nickname || "A user"} has sent you a friend request.`,
  isFromSystem: false,
  isRead: false,
  timestamp: new Date().toISOString(),
  redirectedTo: "/bonfire",
}),
      });

      setSuccessMessage("Successfully sent a friend request.");
      setEmail("");
      await fetchFriends();
    } catch (error: any) {
      console.error(
        "Error sending friend request:",
        error
      );

      setError(
        error?.message ||
        "An error occurred while sending the friend request."
      );
    } finally {
      setSendingRequest(false);
    }
  };

  // ============================================================
  // Accept Friend Request
  // ============================================================

  const acceptFriendRequest = async (
    friendId: string
  ) => {
    if (!user) return;

    try {
      const currentUserDoc = await getUserDocument(user.uid);
      const friendUserDoc = await getUserDocument(friendId);

      const currentData = currentUserDoc.data();
      const incomingRequests: string[] = Array.isArray(
        currentData?.acceptedFriendRequests
      )
        ? currentData.acceptedFriendRequests
        : [];

      if (!incomingRequests.includes(friendId)) {
        alert("Friend request not found.");
        return;
      }

      const batch = writeBatch(db);

      batch.update(currentUserDoc.ref, {
        friends: arrayUnion(friendId),
        acceptedFriendRequests: arrayRemove(friendId),
      });

      batch.update(friendUserDoc.ref, {
        friends: arrayUnion(user.uid),
        sentFriendRequests: arrayRemove(user.uid),
        notifications: arrayUnion({
  id: `${user.uid}-${Date.now()}`,
  message: `${currentData?.nickname || "A user"} accepted your friend request.`,
  isFromSystem: false,
  isRead: false,
  timestamp: new Date().toISOString(),
  redirectedTo: "/bonfire",
}),
      });

      await batch.commit();
      await fetchFriends();
      alert("Friend request accepted.");
    } catch (error) {
      console.error(
        "Error accepting friend request:",
        error
      );

      alert("Could not accept friend request.");
    }
  };

  // ============================================================
  // Reject Friend Request
  // ============================================================

  const rejectFriendRequest = async (
    friendId: string
  ) => {
    if (!user) return;

    try {
      const currentUserDoc = await getUserDocument(user.uid);
      const friendUserDoc = await getUserDocument(friendId);

      const currentData = currentUserDoc.data();
      const incomingRequests: string[] = Array.isArray(
        currentData?.acceptedFriendRequests
      )
        ? currentData.acceptedFriendRequests
        : [];

      if (!incomingRequests.includes(friendId)) {
        alert("Friend request not found.");
        return;
      }

      const batch = writeBatch(db);

      batch.update(currentUserDoc.ref, {
        acceptedFriendRequests: arrayRemove(friendId),
      });

      batch.update(friendUserDoc.ref, {
        sentFriendRequests: arrayRemove(user.uid),
      });

      await batch.commit();
      await fetchFriends();
      alert("Friend request rejected.");
    } catch (error) {
      console.error(
        "Error rejecting friend request:",
        error
      );

      alert("Could not reject friend request.");
    }
  };

  // ============================================================
  // Remove Friend
  // ============================================================

  const removeFriend = async (
    friendId: string
  ) => {
    if (!user) return;

    try {
      const currentUserDoc =
        await getUserDocument(user.uid);

      const friendUserDoc =
        await getUserDocument(friendId);

      const currentUserData =
        currentUserDoc.data();

      const friendUserData =
        friendUserDoc.data();

      const currentFriends: string[] =
        Array.isArray(currentUserData?.friends)
          ? currentUserData.friends
          : [];

      const friendFriends: string[] =
        Array.isArray(friendUserData?.friends)
          ? friendUserData.friends
          : [];

      const updatedCurrentFriends =
        currentFriends.filter(
          (id) => id !== friendId
        );

      const updatedFriendFriends =
        friendFriends.filter(
          (id) => id !== user.uid
        );

      const batch = writeBatch(db);

      batch.update(currentUserDoc.ref, {
        friends: updatedCurrentFriends,
      });

      batch.update(friendUserDoc.ref, {
        friends: updatedFriendFriends,
      });

      await batch.commit();

      await fetchFriends();

      alert("Friend removed successfully.");
    } catch (error) {
      console.error(
        "Error removing friend:",
        error
      );

      alert("Could not remove friend.");
    }
  };

  // ============================================================
  // Block + Remove Friend
  // ============================================================

  const blockAndRemoveFriend = async (
    friendId: string
  ) => {
    if (!user) return;

    try {
      const currentUserDoc =
        await getUserDocument(user.uid);

      const friendUserDoc =
        await getUserDocument(friendId);

      const currentData =
        currentUserDoc.data();

      const friendData =
        friendUserDoc.data();

      const currentFriends: string[] =
        Array.isArray(currentData?.friends)
          ? currentData.friends
          : [];

      const currentBlocked: string[] =
        Array.isArray(currentData?.blocked)
          ? currentData.blocked
          : [];

      const friendFriends: string[] =
        Array.isArray(friendData?.friends)
          ? friendData.friends
          : [];

      const updatedCurrentFriends =
        currentFriends.filter(
          (id) => id !== friendId
        );

      const updatedFriendFriends =
        friendFriends.filter(
          (id) => id !== user.uid
        );

      const updatedBlocked =
        currentBlocked.includes(friendId)
          ? currentBlocked
          : [...currentBlocked, friendId];

      const batch = writeBatch(db);

      batch.update(currentUserDoc.ref, {
        friends: updatedCurrentFriends,
        blocked: updatedBlocked,
      });

      batch.update(friendUserDoc.ref, {
        friends: updatedFriendFriends,
      });

      await batch.commit();

      await fetchFriends();

      alert("Friend blocked and removed successfully.");
    } catch (error) {
      console.error(
        "Error blocking friend:",
        error
      );

      alert("Could not block friend.");
    }
  };

  // ============================================================
  // Start DM
  // ============================================================

  const handleMessageFriend = async (
    friendId: string,
    _friendNickname: string
  ) => {
    if (!user) return;

    try {
      const monoidId = await openOrCreateDirectMessage({
        currentUid: user.uid,
        otherUid: friendId,
      });
      navigate(`/monoid/${monoidId}`);
    } catch (error) {
      console.error("Error creating DM:", error);
      alert(
        error instanceof Error && error.message === "not-friends"
          ? t("friends.notFriends")
          : "Could not start conversation."
      );
    }
  };

  // ============================================================
  // Toggle Monoid Friend
  // ============================================================

  const toggleFriend = (id: string) => {
    const targetFriend =
      friends.find((friend) => friend.id === id);

    if (!targetFriend || targetFriend.pending) {
      return;
    }

    setSelectedFriends((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // ============================================================
  // Create Monoid
  // ============================================================

  const handleMonoidSubmit = async () => {
    if (!user) return;

    try {
      const selectedMemberIds = Object.keys(
        selectedFriends
      ).filter((id) => {
        const friend = friends.find(
          (item) => item.id === id
        );

        return (
          selectedFriends[id] &&
          friend &&
          !friend.pending
        );
      });

      const memberIds = [
        ...new Set([
          ...selectedMemberIds,
          user.uid,
        ]),
      ];

      if (memberIds.length < 2) {
        alert(
          "Please select at least one friend."
        );
        return;
      }

      // --------------------------------------------------------
      // Create monoid
      // --------------------------------------------------------

      const monoidRef = doc(collection(db, "monoids"));
      const chatRef = doc(collection(db, "chats"));
      const batch = writeBatch(db);

      batch.set(monoidRef, {
          createdAt: serverTimestamp(),
          createdBy: user.uid,
          name:
            "Monoid " +
            new Date().toLocaleString(),
          members: memberIds,
          dm: false,
          systemApproved: true,
      });

      // --------------------------------------------------------
      // Create members subcollection
      // --------------------------------------------------------

      for (const memberId of memberIds) {
        const memberDoc =
          await getUserById(memberId);

        const nickname =
          memberDoc?.data()?.nickname ||
          "Unknown";

        batch.set(
          doc(db, "monoids", monoidRef.id, "members", memberId),
          {
            id: memberId,
            nickname,
            systemApproved: true,
          }
        );
      }

      // --------------------------------------------------------
      // Create chat
      // --------------------------------------------------------

      batch.set(chatRef, {
          monoidId: monoidRef.id,
          members: memberIds,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
          lastMessage: null,
          type: "monoid",
          systemApproved: true,
      });

      await batch.commit();

      setShowMonoidModal(false);
      setSelectedFriends({});

      await fetchMonoids();

      alert("⚡ Monoid created!");
    } catch (error) {
      console.error(
        "Error creating monoid/chat:",
        error
      );

      alert("Error occurred while creating Monoid.");
    }
  };

  // ============================================================
  // Filter Friends
  // ============================================================

  const filteredFriends =
    friends.filter((friend) =>
      friend.nickname
        .toLowerCase()
        .includes(
          searchTerm.toLowerCase()
        )
    );

  // ============================================================
  // Render
  // ============================================================

  return (
    <Wrapper>
      <SideMenu coinCount={coinCount} />
      <Sidebar>
        <SidebarTitle>
          My Monoids
        </SidebarTitle>

        {monoids.length > 0 ? (
          monoids.map((monoid) => (
            <MonoidItem
              key={monoid.id}
              onClick={() =>
                navigate(
                  `/monoid/${monoid.id}`
                )
              }
            >
              {monoid.name}
            </MonoidItem>
          ))
        ) : (
          <NoMonoidsMessage>
            No Monoids Found
          </NoMonoidsMessage>
        )}
        <SidebarActions>
          <BlueButton
            type="button"
            onClick={() => setShowMonoidModal(true)}
          >
            Create Monoid
          </BlueButton>
          <PurpleButton to="/gadtac-global">
            Go to Gadtac Global
          </PurpleButton>
        </SidebarActions>
      </Sidebar>

      <MainPanel>
      <PanelCard>
      <PanelTitle>{t("friends.addFriend")}</PanelTitle>
      <CenterBox>
        <Form onSubmit={sendFriendRequest}>
          <StyledInput
            type="text"
            placeholder={t("friends.addPlaceholder")}
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            disabled={sendingRequest}
          />

          <StyledButton
            type="submit"
            disabled={sendingRequest}
          >
            {sendingRequest
              ? "Sending..."
              : t("friends.sendRequest")}
          </StyledButton>
        </Form>

        {error && (
          <ErrorMessage>
            {error}
          </ErrorMessage>
        )}

        {successMessage && (
          <SuccessMessage>
            {successMessage}
          </SuccessMessage>
        )}
      </CenterBox>
      </PanelCard>

      {/* ======================================================
          Friends Modal
          ====================================================== */}

      {showFriendsModal && (
        <PanelCard>
        <FriendsModal
          onClick={closeContextMenu}
        >
          <FriendsModalHeader>
            <FriendsModalTitle>
              Friends
            </FriendsModalTitle>
          </FriendsModalHeader>

          <SearchInput
            type="text"
            placeholder="Search friends..."
            value={searchTerm}
            onChange={(e) =>
              setSearchTerm(e.target.value)
            }
          />

          <FriendsListContainer>
            {loadingFriends ? (
              <LoadingText>
                Loading friends...
              </LoadingText>
            ) : filteredFriends.length > 0 ? (
              filteredFriends.map(
                (friend) => (
                  <FriendItemContainer
                    key={friend.id}
                    onClick={() => {
                      if (!friend.pending) {
                        navigate(
                          `/profile/${friend.id}`
                        );
                      }
                    }}
                    onContextMenu={(e) =>
                      handleRightClick(
                        e,
                        friend.id,
                        friend.nickname
                      )
                    }
                  >
                    <FriendName>
                      <RatedNickname uid={friend.id} name={friend.nickname} />

                      {friend.pending && (
                        <PendingBadge>
                          {friend.incoming
                            ? "(Request)"
                            : "(Pending)"}
                        </PendingBadge>
                      )}
                    </FriendName>

                    {/* ------------------------------------------
                        Incoming Friend Request
                        ------------------------------------------ */}

                    {friend.pending &&
                      friend.incoming && (
                        <PendingActions>
                          <AcceptButton
                            onClick={(e) => {
                              e.stopPropagation();

                              acceptFriendRequest(
                                friend.id
                              );
                            }}
                            title="Accept"
                          >
                            ✓
                          </AcceptButton>

                          <RejectButton
                            onClick={(e) => {
                              e.stopPropagation();

                              rejectFriendRequest(
                                friend.id
                              );
                            }}
                            title="Reject"
                          >
                            ×
                          </RejectButton>
                        </PendingActions>
                      )}

                    {/* ------------------------------------------
                        DM Button
                        ------------------------------------------ */}

                    {!friend.pending && (
                      <MessageButton
                        onClick={(e) => {
                          e.stopPropagation();

                          handleMessageFriend(
                            friend.id,
                            friend.nickname
                          );
                        }}
                        title="Message"
                      >
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M8 10H8.01M12 10H12.01M16 10H16.01M9 16H5C3.89543 16 3 15.1046 3 14V6C3 4.89543 3 4 5 4H19C20.1046 4 21 4.89543 21 6V14C21 15.1046 20.1046 16 19 16H14L9 21V16Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </MessageButton>
                    )}
                  </FriendItemContainer>
                )
              )
            ) : (
              <EmptyText>
                {searchTerm
                  ? "No matching friends found"
                  : "No friends to display"}
              </EmptyText>
            )}
          </FriendsListContainer>

          {/* ==================================================
              Context Menu
              ================================================== */}

          {contextMenu.visible && (
            <ContextMenu
              style={{
                left: contextMenu.x,
                top: contextMenu.y,
              }}
              onClick={(e) =>
                e.stopPropagation()
              }
            >
              <ContextMenuItem
                onClick={() => {
                  const selectedFriend =
                    friends.find(
                      (friend) =>
                        friend.id ===
                        contextMenu.friendId
                    );

                  if (
                    selectedFriend &&
                    !selectedFriend.pending
                  ) {
                    handleMessageFriend(
                      contextMenu.friendId,
                      contextMenu.friendNickname
                    );
                  }

                  closeContextMenu();
                }}
              >
                Message
              </ContextMenuItem>

              <ContextMenuItem
                danger
                onClick={async () => {
                  const confirmed =
                    window.confirm(
                      "Remove this friend?"
                    );

                  if (!confirmed) {
                    closeContextMenu();
                    return;
                  }

                  await removeFriend(
                    contextMenu.friendId
                  );

                  closeContextMenu();
                }}
              >
                Remove Friend
              </ContextMenuItem>

              <ContextMenuItem
                danger
                onClick={async () => {
                  const confirmed =
                    window.confirm(
                      "Remove and block this friend?"
                    );

                  if (!confirmed) {
                    closeContextMenu();
                    return;
                  }

                  await blockAndRemoveFriend(
                    contextMenu.friendId
                  );

                  closeContextMenu();
                }}
              >
                Remove & Block
              </ContextMenuItem>
            </ContextMenu>
          )}
        </FriendsModal>
        </PanelCard>
      )}
      </MainPanel>

      {/* ======================================================
          Create Monoid Modal
          ====================================================== */}

      {showMonoidModal && (
        <ModalOverlay>
          <ModalContent>
            <h3>
              Invite Friends
            </h3>

            {friends
              .filter(
                (friend) =>
                  !friend.pending
              )
              .map((friend) => (
                <div
                  key={friend.id}
                  style={{
                    marginBottom: "10px",
                    textAlign: "left",
                  }}
                >
                  <label>
                    <input
                      type="checkbox"
                      checked={
                        !!selectedFriends[
                          friend.id
                        ]
                      }
                      onChange={() =>
                        toggleFriend(
                          friend.id
                        )
                      }
                    />

                    {` ${friend.nickname}`}
                  </label>
                </div>
              ))}

            {friends.filter(
              (friend) =>
                !friend.pending
            ).length === 0 && (
              <p
                style={{
                  color: "#aaa",
                }}
              >
                You don't have any friends
                to invite.
              </p>
            )}

            <div
              style={{
                marginTop: "10px",
                textAlign: "right",
              }}
            >
              <button
                onClick={() => {
                  setShowMonoidModal(false);
                  setSelectedFriends({});
                }}
                style={{
                  marginRight: "10px",
                }}
              >
                Cancel
              </button>

              <button
                onClick={
                  handleMonoidSubmit
                }
              >
                Submit
              </button>
            </div>
          </ModalContent>
        </ModalOverlay>
      )}
    </Wrapper>
  );
}
