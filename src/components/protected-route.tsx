import { useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { Navigate } from "react-router-dom";
import { auth } from "../firebase";
import LoadingScreen from "./loading-screen";
import GithubLegalGate from "./github-legal-gate";
import { isGithubLegalPending } from "../game/github-signup";

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, loading, error] = useAuthState(auth);
  const [gateVersion, setGateVersion] = useState(0);

  if (loading) return <LoadingScreen />;
  if (error) return <div role="alert">Unable to verify login status: {error.message}</div>;
  if (!user) return <Navigate to="/login" replace />;

  if (isGithubLegalPending(user.uid)) {
    return (
      <GithubLegalGate
        key={`${user.uid}-${gateVersion}`}
        onCompleted={() => setGateVersion((value) => value + 1)}
      />
    );
  }

  return children;
}
