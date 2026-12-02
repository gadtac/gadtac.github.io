import styled from "styled-components";
import { useEffect, useState } from "react";
import TopBar from "./topbar";
import { auth } from "../firebase";
import { getUserDocument } from "../user-document";

const Container = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2000;
`;

export default function SideMenu({ coinCount }: { coinCount?: number | null }) {
  const embedded = window.self !== window.top;
  const fractalView =
    new URLSearchParams(window.location.search).get("fractal") === "1" ||
    document.documentElement.dataset.fractalView === "true";
  const [resolvedCoinCount, setResolvedCoinCount] = useState<number | null>(
    typeof coinCount === "number" ? coinCount : null
  );

  useEffect(() => {
    if (embedded) return;
    if (typeof coinCount === "number") {
      setResolvedCoinCount(coinCount);
      return;
    }

    const loadCoinCount = async () => {
      if (!auth.currentUser) {
        setResolvedCoinCount(0);
        return;
      }

      try {
        const userDocument = await getUserDocument(auth.currentUser.uid);
        setResolvedCoinCount(userDocument?.data()?.coins ?? 0);
      } catch (error) {
        console.error("Error loading coin count:", error);
        setResolvedCoinCount(0);
      }
    };

    loadCoinCount();
  }, [coinCount, embedded]);

  if (embedded && !fractalView) return null;
  return (
    <Container>
      <TopBar coinCount={resolvedCoinCount} />
    </Container>
  );
}
