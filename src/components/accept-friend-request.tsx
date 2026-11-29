import { useParams, useNavigate } from "react-router-dom";
import styled from "styled-components";
import SideMenu from "./sidemenu";
import { useState, useEffect } from "react";
import { auth, db } from "../firebase";
import { updateDoc, arrayUnion, arrayRemove, collection, query, where, getDocs } from "firebase/firestore";

const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  color: white;
  text-align: center;
`;

const Button = styled.button`
  padding: 10px 20px;
  background-color: #ffd700;
  color: black;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  margin-top: 10px;

  &:hover {
    background-color: #cca300;
  }
`;

const SmallButton = styled.button`
  background: none;
  border: none;
  color: #888;
  font-size: 14px;
  cursor: pointer;
  margin-top: 5px;

  &:hover {
    color: #ccc;
  }
`;

const FriendRequestAcceptance = () => {
  const { friendId } = useParams();  // Get friendId from URL
  const [message, setMessage] = useState("");
  const [friendEmail, setFriendEmail] = useState(null);
  const [loading, setLoading] = useState(true); // Add a loading state
  const navigate = useNavigate();
  const user = auth.currentUser;

  useEffect(() => {
    if (!user) {
      navigate("/login", { replace: true });
      return;
    }

    const checkFriendRequest = async () => {
      try {
        if (!friendId) {
          setMessage("Friend ID is invalid.");
          setLoading(false);
          return;
        }

        // Query for friend by matching the 'id' field
        const friendRef = query(collection(db, "users"), where("id", "==", friendId));
        const friendDocSnapshot = await getDocs(friendRef);

        if (friendDocSnapshot.empty) {
          setMessage("User not found.");
          setLoading(false);
          return;
        }

        const friendDoc = friendDocSnapshot.docs[0]; // Take the first document from the query snapshot
        const friendData = friendDoc.data();
        setFriendEmail(friendData?.email || "Unknown");

        // Check if current user has already accepted the friend request
        const userRef = query(collection(db, "users"), where("id", "==", user.uid));
        const userDocSnapshot = await getDocs(userRef);
        const userDoc = userDocSnapshot.docs[0];
        const userData = userDoc.data();

        if (!userData) {
          setMessage("User data not found.");
          setLoading(false);
          return;
        }

        const userFriends: string[] = Array.isArray(userData.friends)
          ? userData.friends
          : [];

        if (userFriends.includes(friendId)) {
          setMessage("You are already friends with this user.");
          setLoading(false);
          return;
        }

        const incomingRequests: string[] = Array.isArray(userData.acceptedFriendRequests)
          ? userData.acceptedFriendRequests
          : [];

        if (!incomingRequests.includes(friendId)) {
          setMessage("No pending friend request found.");
          setLoading(false);
          return;
        }

        setLoading(false);
      } catch (error) {
        console.error("Error checking friend request:", error);
        setMessage("An error occurred.");
        setLoading(false);
      }
    };

    checkFriendRequest();
  }, [user, friendId, navigate]);

  const acceptFriendRequest = async () => {
    if (!user || !friendId || !friendEmail) {
      console.error("Missing user, friendId, or friendEmail");
      setMessage("Missing required data. Please try again.");
      return; 
    }
  
    try {
      console.log("Accepting friend request...");
  
      // Query for user and friend by matching 'id' field
      const userRef = query(collection(db, "users"), where("id", "==", user.uid));
      const friendRef = query(collection(db, "users"), where("id", "==", friendId));
  
      const userDocSnapshot = await getDocs(userRef);
      const friendDocSnapshot = await getDocs(friendRef);
  
      if (userDocSnapshot.empty || friendDocSnapshot.empty) {
        console.error("User or Friend document not found");
        setMessage("User or Friend document not found.");
        return;
      }
  
      const userDoc = userDocSnapshot.docs[0];
      const friendDoc = friendDocSnapshot.docs[0];
      const userData = userDoc.data();

      await updateDoc(userDoc.ref, {
        friends: arrayUnion(friendId),
        acceptedFriendRequests: arrayRemove(friendId),
      });

      await updateDoc(friendDoc.ref, {
        friends: arrayUnion(user.uid),
        sentFriendRequests: arrayRemove(user.uid),
        notifications: arrayUnion({
          id: `${user.uid}-${Date.now()}`,
          message: `${userData?.nickname || "A user"} accepted your friend request!`,
          isFromSystem: false,
          isRead: false,
          timestamp: new Date().toISOString(),
          redirectedTo: "/bonfire",
        }),
      });

      setMessage(`You are now friends with ${friendEmail}!`);
    } catch (error) {
      console.error("Error accepting friend request:", error);
      setMessage("An error occurred. Please try again later.");
    }
  };
  

  const rejectFriendRequest = async () => {
    if (!user || !friendId) return;

    try {
      const userRef = query(collection(db, "users"), where("id", "==", user.uid));
      const friendRef = query(collection(db, "users"), where("id", "==", friendId));

      const userDocSnapshot = await getDocs(userRef);
      const friendDocSnapshot = await getDocs(friendRef);

      if (userDocSnapshot.empty || friendDocSnapshot.empty) {
        console.error("User or Friend document not found");
        return;
      }

      const userDoc = userDocSnapshot.docs[0];
      const friendDoc = friendDocSnapshot.docs[0];

      await updateDoc(userDoc.ref, {
        acceptedFriendRequests: arrayRemove(friendId),
      });

      await updateDoc(friendDoc.ref, {
        sentFriendRequests: arrayRemove(user.uid),
      });

      navigate("/");
    } catch (error) {
      console.error("Error rejecting friend request:", error);
    }
  };

  return (
    <>
      <SideMenu />
      <Container>
      {loading ? (
        <p>Loading...</p>
      ) : message ? (
        <p>{message}</p>
      ) : (
        <>
          <p>Friend request from: {friendEmail}</p>
          <Button onClick={acceptFriendRequest}>Accept Friend Request</Button>
          <br />
          <SmallButton onClick={rejectFriendRequest}>Reject</SmallButton>
        </>
      )}
    </Container>
    </>
  );
};

export default FriendRequestAcceptance;
