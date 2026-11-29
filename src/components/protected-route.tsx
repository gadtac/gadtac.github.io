import { useAuthState } from "react-firebase-hooks/auth";
import { Navigate } from "react-router-dom";
import { auth } from "../firebase";
import LoadingScreen from "./loading-screen";

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, loading, error] = useAuthState(auth);

  if (loading) return <LoadingScreen />;
  if (error) return <div role="alert">Unable to verify login status: {error.message}</div>;
  if (!user) return <Navigate to="/login" replace />;

  return children;
}
