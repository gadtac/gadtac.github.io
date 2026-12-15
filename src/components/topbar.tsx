import { useEffect, useRef, useState, ReactNode } from "react";
import { useNavigate, Link } from "react-router-dom";
import styled from "styled-components";
import gadtacLogo from './gadtac.png';
import { doc, setDoc, updateDoc, collection, query, where, getDocs, deleteDoc, onSnapshot } from "firebase/firestore";
import { db, auth } from "../firebase";
import { signOut } from "firebase/auth";
import { useLanguage } from "../language";
import CoinShop from "./coin-shop";
import { syncStreak } from "../game/inventory";
import { syncUserProgress } from "../game/user-progress";
import { DROPDOWN_CLOSE_DELAY_MS } from "../game/dropdown";
import GlobalSearch from "./global-search";
import { useDesktopWidgets } from "./desktop-widgets";

const TopBarContainer = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 8px;
  padding: 0 16px;
  font-size: 18px;
  font-weight: bold;
  background: var(--topbar-background, #2c3e50);
  color: white;
  z-index: 10000;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  height: 60px;
  isolation: isolate;
`;

const LeftCluster = styled.div`
  grid-column: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  overflow: visible;
`;

const DropdownMenu = styled.div<{ $visible: boolean }>`
  display: ${(props) => (props.$visible ? 'block' : 'none')};
  position: absolute;
  top: 100%;
  left: 0;
  background-color: #34495e;
  border-radius: 6px;
  overflow: hidden;
  white-space: nowrap;
  z-index: 10001;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  min-width: 150px;
  margin-top: 5px;
`;

const Menu = styled.div`
  position: fixed;
  top: 80px;
  right: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  z-index: 10002;

  @media (max-width: 1200px) {
    display: none;
  }
`;

const Logo = styled.img`
  height: 40px;
  width: auto;
  max-width: 120px;
  flex-shrink: 0;
  cursor: pointer;
  transition: transform 0.2s;
  object-fit: contain;

  &:hover {
    transform: scale(1.05);
  }
`;

const NavButtons = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: 4px;
  position: relative;
  margin-left: 12px;
  min-width: 0;

  @media (max-width: 1200px) {
    display: none;
  }
`;

const BurgerWrap = styled.div`
  display: none;
  position: relative;
  margin-left: 8px;
  padding-bottom: 10px;
  margin-bottom: -10px;

  @media (max-width: 1200px) {
    display: inline-block;
  }
`;

const BurgerMenu = styled(DropdownMenu)`
  min-width: 220px;
  max-height: calc(100dvh - 72px);
  overflow-y: auto;
`;

const TopBarButton = styled.button`
  cursor: pointer;
  background: transparent;
  color: white;
  border: none;
  padding: 8px 12px;
  font-size: 16px;
  font-weight: 600;
  border-radius: 6px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  white-space: nowrap;
  line-height: 1;
  position: relative;

  &:hover {
    background: #34495e;
  }
`;

const DropdownWrapper = styled.div`
  position: relative;
  display: inline-block;
  padding-bottom: 10px;
  margin-bottom: -10px;
`;

const DropdownItem = styled.button`
  display: block;
  width: 100%;
  background: transparent;
  color: white;
  font-weight: 500;
  border: none;
  padding: 12px 15px;
  text-align: left;
  cursor: pointer;
  transition: background 0.2s;
  pointer-events: auto;

  &:hover {
    background-color: #3d566e;
  }

  &:not(:last-child) {
    border-bottom: 1px solid #2c3e50;
  }
`;

const StatsContainer = styled.div`
  grid-column: 3;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
`;

const StatPills = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
`;

const StatDisplay = styled.div`
  display: flex;
  align-items: center;
  background: #34495e;
  padding: 6px 12px;
  border-radius: 20px;
  font-weight: 600;
  gap: 6px;
  height: 36px;
  flex-shrink: 0;
  white-space: nowrap;
`;

const StatIcon = styled.span`
  font-size: 18px;
  display: flex;
  align-items: center;
`;

const CoinIcon = styled(StatIcon)`
  color: gold;
`;

const HeartIcon = styled(StatIcon)`
  color: #ff4d4d;
  line-height: 1;
`;

const HeartEmoji = styled.span`
  font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
  font-size: 16px;
  line-height: 1;
  color: initial;
`;

const HeartCount = styled.span`
  font-variant-numeric: tabular-nums;
  min-width: 1ch;
`;

const NotificationWrapper = styled.div`
  position: relative;
  display: inline-flex;
  align-items: center;
`;

const NotificationButton = styled(TopBarButton)`
  padding: 8px 12px;
  font-size: 18px;
`;

const NotificationBadge = styled.span`
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: tomato;
  color: white;
  font-size: 12px;
  border-radius: 999px;
`;

const NotificationDropdown = styled(DropdownMenu)`
  right: 0;
  left: auto;
  width: min(440px, calc(100vw - 24px));
  min-width: 360px;
  max-height: min(70vh, 560px);
  overflow: hidden;
  white-space: normal;
  background-color: #2c3e50;
  display: ${({ $visible }) => ($visible ? "flex" : "none")};
  flex-direction: column;
`;

const NotificationHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid #1f2d3a;
  flex-shrink: 0;
`;

const NotificationTitle = styled.strong`
  font-size: 15px;
`;

const ClearNotificationsButton = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 6px 12px;
  background: #1d9bf0;
  color: white;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;

  &:disabled {
    background: #4a5d70;
    color: #c5d0da;
    cursor: default;
  }
`;

const NotificationList = styled.div`
  overflow-y: auto;
  flex: 1;
  min-height: 180px;
`;

const NotificationItemButton = styled.button`
  width: 100%;
  background: transparent;
  color: white;
  border: none;
  padding: 14px 16px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  white-space: normal;
  border-bottom: 1px solid #243342;

  &:hover {
    background-color: #3d566e;
  }

  &:disabled {
    cursor: default;
    opacity: 0.7;
  }
`;

const NotificationMessage = styled.span`
  display: block;
  color: white;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.45;
`;

const NotificationTime = styled.span`
  color: #b0c5d6;
  font-size: 12px;
`;

const MenuItem = styled.div`
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid white;
  height: 50px;
  width: 50px;
  border-radius: 50%;
  z-index: 1010;
  background-color: #111;

  svg {
    width: 30px;
    fill: white;
  }

  &.log-out {
    border-color: tomato;

    svg {
      fill: tomato;
    }
  }

  &:hover {
    background-color: #444;
  }
`;

interface DropdownItemConfig {
  label: string;
  path?: string;
  onClick?: () => void;
}

interface TopBarNavButton {
  key: string;
  label: string;
  path?: string;
  onClick?: () => void;
  dropdownItems?: DropdownItemConfig[];
}

interface TopBarMenuItem {
  key: string;
  to?: string;
  onClick?: () => void;
  icon?: ReactNode;
  className?: string;
  title?: string;
}

interface NotificationItem {
  id: string;
  message: string;
  isFromSystem: boolean;
  isRead: boolean;
  timestamp: any;
  redirectedTo: string | null;
}

interface TopBarProps {
  coinCount: number | null;
  navButtons?: TopBarNavButton[];
  menuItems?: TopBarMenuItem[];
  logoLink?: string;
  showStats?: boolean;
  rightContent?: ReactNode;
}

export default function TopBar({
  coinCount,
  navButtons,
  menuItems,
  logoLink = "/",
  showStats = true,
  rightContent,
}: TopBarProps) {
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const { toggleLauncher } = useDesktopWidgets();
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [hearts, setHearts] = useState<number | null>(null);
  const [liveCoins, setLiveCoins] = useState<number | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const dropdownCloseTimer = useRef<number | null>(null);
  const notificationCloseTimer = useRef<number | null>(null);
  const clockOrigin = useRef({ server: Date.now(), perf: performance.now() });
  const barRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState(
    () => (typeof window === "undefined" ? 1400 : window.innerWidth)
  );
  const [statsWidth, setStatsWidth] = useState(480);
  const [clockMs, setClockMs] = useState(() => Date.now());
  const currentUser = auth.currentUser;

  useEffect(() => {
    const bar = barRef.current;
    const stats = statsRef.current;
    const apply = () => {
      if (bar) setBarWidth(bar.clientWidth);
      if (stats) setStatsWidth(stats.clientWidth);
    };
    apply();
    const observer = new ResizeObserver(apply);
    if (bar) observer.observe(bar);
    if (stats) observer.observe(stats);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const fontId = "gadtac-clock-font";
    if (!document.getElementById(fontId)) {
      const fontLink = document.createElement("link");
      fontLink.id = fontId;
      fontLink.rel = "stylesheet";
      fontLink.href =
        "https://fonts.googleapis.com/css2?family=B612+Mono:wght@400;700&display=swap";
      document.head.appendChild(fontLink);
    }

    let active = true;
    let timeoutId = 0;
    let synced = false;

    const currentClockMs = () =>
      clockOrigin.current.server + (performance.now() - clockOrigin.current.perf);

    const scheduleNext = () => {
      window.clearTimeout(timeoutId);
      const now = currentClockMs();
      timeoutId = window.setTimeout(() => {
        if (!active) return;
        setClockMs(currentClockMs());
        scheduleNext();
      }, Math.max(16, 1000 - (now % 1000)));
    };

    const applySync = (serverTime: number, receivedAt: number) => {
      const incoming = serverTime + (performance.now() - receivedAt);
      const current = currentClockMs();
      if (synced && Math.abs(incoming - current) < 1200) {
        return;
      }
      synced = true;
      clockOrigin.current = { server: serverTime, perf: receivedAt };
      setClockMs(currentClockMs());
      scheduleNext();
    };

    const syncServerTime = async () => {
      const requestStartedAt = performance.now();

      try {
        const response = await fetch("/", { method: "HEAD", cache: "no-store" });
        const responseReceivedAt = performance.now();
        const dateHeader = response.headers.get("Date");
        const parsed = dateHeader ? Date.parse(dateHeader) : NaN;

        if (!response.ok || !Number.isFinite(parsed)) {
          throw new Error("The app server did not return a valid Date header.");
        }

        if (active) {
          applySync(
            parsed + 500 + (responseReceivedAt - requestStartedAt) / 2,
            responseReceivedAt
          );
        }
      } catch (error) {
        console.error("Could not synchronize the top-bar clock with the server:", error);
      }
    };

    setClockMs(currentClockMs());
    scheduleNext();
    void syncServerTime();
    const syncInterval = window.setInterval(() => void syncServerTime(), 60_000);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      window.clearInterval(syncInterval);
    };
  }, []);

  const defaultNavButtons: TopBarNavButton[] = [
    {
      key: "writing",
      label: t("nav.writing"),
      dropdownItems: [
        { label: t("nav.notes"), path: "/notes" },
        { label: t("footer.assistant"), path: "/assistant" },
        { label: t("nav.preprints"), path: "/papers" },
        { label: t("nav.createGadtac"), path: "/create-problem" },
      ],
    },
    {
      key: "playground",
      label: t("nav.playground"),
      dropdownItems: [
        { label: t("nav.problems"), path: "/playground" },
        { label: t("nav.problemSets"), path: "/problem-sets" },
        { label: t("nav.courses"), path: "/courses" },
        { label: t("nav.localProblemCommunity"), path: "/local-problem-community" },
      ],
    },
    {
      key: "social",
      label: t("nav.social"),
      dropdownItems: [
        { label: t("nav.gadtacGlobal"), path: "/gadtac-global" },
        { label: t("nav.gammas"), path: "/gammas" },
        { label: t("nav.bonfire"), path: "/bonfire" },
      ],
    },
    {
      key: "contests",
      label: t("nav.contests"),
      path: "/contests",
    },
  ];

  const navItems = navButtons ?? defaultNavButtons;

  const onLogOut = async () => {
    const ok = confirm(t("menu.logoutConfirm"));
    if (ok) {
      await signOut(auth);
      navigate("/login");
    }
  };

  const defaultMenuItems: TopBarMenuItem[] = [
    {
      key: "profile",
      to: "/profile",
      title: t("menu.profile"),
      icon: (
        <svg
          fill="currentColor"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M10 8a3 3 0 100-6 3 3 0 000 6zM3.465 14.493a1.23 1.23 0 00.41 1.412A9.957 9.957 0 0010 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 00-13.074.003z" />
        </svg>
      ),
    },
    {
      key: "badges",
      to: "/badges",
      title: t("menu.badges"),
      icon: (
        <svg fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 1.6l1.9 3.9 4.3.6-3.1 3 .7 4.3L10 11.4 6.2 13.4l.7-4.3-3.1-3 4.3-.6L10 1.6z" />
        </svg>
      ),
    },
    {
      key: "settings",
      to: "/settings",
      title: t("menu.settings"),
      icon: (
        <svg
          fill="currentColor"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M7.84 1.804A1 1 0 018.82 1h2.36a1 1 0 01.98.804l.331 1.652a6.993 6.993 0 011.929.87l1.548-.75a1 1 0 011.212.308l1.18 2.044a1 1 0 01-.217 1.332l-1.247.996a7.05 7.05 0 010 1.746l1.247.996a1 1 0 01.217 1.332l-1.18 2.044a1 1 0 01-1.212.308l-1.548-.75a6.993 6.993 0 01-1.929.87l-.331 1.652a1 1 0 01-.98.804H8.82a1 1 0 01-.98-.804l-.331-1.652a6.993 6.993 0 01-1.929-.87l-1.548.75a1 1 0 01-1.212-.308l-1.18-2.044a1 1 0 01.217-1.332l1.247-.996a7.05 7.05 0 010-1.746L2.197 7.26a1 1 0 01-.217-1.332l1.18-2.044a1 1 0 011.212-.308l1.548.75a6.993 6.993 0 011.929-.87l.331-1.652zM10 13a3 3 0 100-6 3 3 0 000 6z"
          />
        </svg>
      ),
    },
    {
      key: "widgets",
      onClick: toggleLauncher,
      title: t("widgets.launcherTitle"),
      icon: (
        <svg
          fill="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z" />
        </svg>
      ),
    },
    {
      key: "bonfire",
      to: "/bonfire",
      title: t("menu.bonfire"),
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          className="size-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z"
          />
        </svg>
      ),
    },
    {
      key: "logout",
      onClick: onLogOut,
      className: "log-out",
      title: t("menu.logOut"),
      icon: (
        <svg
          fill="currentColor"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            clipRule="evenodd"
            fillRule="evenodd"
            d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
          />
          <path
            clipRule="evenodd"
            fillRule="evenodd"
            d="M19 10a.75.75 0 00-.75-.75H8.704l1.048-.943a.75.75 0 10-1.004-1.114l-2.5 2.25a.75.75 0 000 1.114l2.5 2.25a.75.75 0 101.004-1.114l-1.048-.943h9.546A.75.75 0 0019 10z"
          />
        </svg>
      ),
    },
  ];

  const menuItemList = menuItems ?? defaultMenuItems;

  useEffect(() => {
    if (!currentUser?.uid) return;

    const interval = setInterval(async () => {
      try {
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("id", "==", currentUser.uid));
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          const userDoc = querySnapshot.docs[0];

          if (userDoc.id !== currentUser.uid) {
            const newUserRef = doc(db, "users", currentUser.uid);
            await setDoc(newUserRef, {
              ...userDoc.data(),
              id: currentUser.uid,
              lastVisit: new Date().toISOString(),
            });
            await deleteDoc(userDoc.ref);
          } else {
            const userRef = doc(db, "users", currentUser.uid);
            await updateDoc(userRef, {
              lastVisit: new Date().toISOString(),
            });
          }
        }
      } catch (err) {
        console.error("Error updating lastVisit:", err);
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    syncStreak(currentUser.uid)
      .then(() => syncUserProgress(currentUser.uid))
      .catch((error) => {
        console.error("Error reconciling streak and rating:", error);
      });
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    const usersRef = collection(db, "users");
    const q = query(usersRef, where("id", "==", currentUser.uid));

    const unsubscribe = onSnapshot(
      q,
      (querySnapshot) => {
        if (querySnapshot.empty) {
          setHearts(5);
          setLiveCoins(null);
          setNotifications([]);
          setUnreadCount(0);
          return;
        }

        const userDoc =
          querySnapshot.docs.find((entry) => entry.id === currentUser.uid) ??
          querySnapshot.docs[0];
        const userData = userDoc.data();
        setHearts(userData.hearts ?? 5);
        setLiveCoins(typeof userData.coins === "number" ? userData.coins : 0);

        const items = Array.isArray(userData.notifications)
          ? userData.notifications.map((item: any, index: number) => ({
              id: item.id || `${userDoc.id}-${index}`,
              message: item.message || "",
              isFromSystem: item.isFromSystem ?? false,
              isRead: item.isRead ?? false,
              timestamp: item.timestamp?.toDate ? item.timestamp.toDate() : item.timestamp || null,
              redirectedTo: item.redirectedTo || null,
            }))
          : [];

        setNotifications(items);
        setUnreadCount(items.filter((item) => !item.isRead).length);
      },
      (err) => {
        console.error("Error listening for user updates:", err);
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  const handleNotificationClick = async (notification: NotificationItem) => {
    if (!currentUser) return;

    setShowNotifications(false);

    try {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("id", "==", currentUser.uid));
      const querySnapshot = await getDocs(q);
      if (querySnapshot.empty) return;

      const userDoc = querySnapshot.docs[0];
      const userData = userDoc.data();
      const currentNotifications = Array.isArray(userData.notifications)
        ? userData.notifications
        : [];

      const updatedNotifications = currentNotifications.map((item: any) =>
        item.id === notification.id
          ? {
              ...item,
              isRead: true,
            }
          : item
      );

      await updateDoc(userDoc.ref, { notifications: updatedNotifications });
    } catch (err) {
      console.error("Error marking notification read:", err);
    }

    if (notification.redirectedTo) {
      navigate(notification.redirectedTo);
    }
  };

  const handleClearNotifications = async () => {
    if (!currentUser || notifications.length === 0) return;

    try {
      const usersRef = collection(db, "users");
      const q = query(usersRef, where("id", "==", currentUser.uid));
      const querySnapshot = await getDocs(q);
      if (querySnapshot.empty) return;

      const userDoc =
        querySnapshot.docs.find((entry) => entry.id === currentUser.uid) ??
        querySnapshot.docs[0];
      await updateDoc(userDoc.ref, { notifications: [] });
      setNotifications([]);
      setUnreadCount(0);
    } catch (err) {
      console.error("Error clearing notifications:", err);
    }
  };

  const handleBellToggle = () => {
    if (notificationCloseTimer.current != null) {
      window.clearTimeout(notificationCloseTimer.current);
      notificationCloseTimer.current = null;
    }
    setShowNotifications((prev) => !prev);
  };

  const handleNotificationHover = (inside: boolean) => {
    if (notificationCloseTimer.current != null) {
      window.clearTimeout(notificationCloseTimer.current);
      notificationCloseTimer.current = null;
    }
    if (inside) return;
    notificationCloseTimer.current = window.setTimeout(() => {
      setShowNotifications(false);
      notificationCloseTimer.current = null;
    }, DROPDOWN_CLOSE_DELAY_MS);
  };

  const clearDropdownCloseTimer = () => {
    if (dropdownCloseTimer.current != null) {
      window.clearTimeout(dropdownCloseTimer.current);
      dropdownCloseTimer.current = null;
    }
  };

  const handleDropdownHover = (id: string, open: boolean) => {
    clearDropdownCloseTimer();
    if (open) {
      setOpenDropdownId(id);
      return;
    }
    dropdownCloseTimer.current = window.setTimeout(() => {
      setOpenDropdownId((current) => (current === id ? null : current));
      dropdownCloseTimer.current = null;
    }, DROPDOWN_CLOSE_DELAY_MS);
  };

  useEffect(
    () => () => {
      clearDropdownCloseTimer();
      if (notificationCloseTimer.current != null) {
        window.clearTimeout(notificationCloseTimer.current);
      }
    },
    []
  );

  const compactHearts = statsWidth < 340;
  const hideClockZone = barWidth < 920;
  const compactSearch = barWidth < 560;

  const renderHearts = () => {
    const count = hearts ?? 0;
    if (compactHearts) {
      return (
        <>
          <HeartEmoji aria-hidden>❤️</HeartEmoji>
          <HeartCount>{count}</HeartCount>
        </>
      );
    }

    return Array(5)
      .fill(0)
      .map((_, i) => (
        <HeartIcon key={i}>{i < count ? "❤️" : "🤍"}</HeartIcon>
      ));
  };

  const clockDate = new Date(clockMs);
  const padClock = (value: number) => String(value).padStart(2, "0");
  const clockZone =
    new Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
      .formatToParts(clockDate)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  const clockText = `${padClock(clockDate.getHours())}:${padClock(clockDate.getMinutes())}:${padClock(clockDate.getSeconds())}${hideClockZone || !clockZone ? "" : ` ${clockZone}`}`;

  const renderNavItem = (item: TopBarNavButton) =>
    item.dropdownItems ? (
      <DropdownWrapper
        key={item.key}
        onMouseEnter={() => handleDropdownHover(item.key, true)}
        onMouseLeave={() => handleDropdownHover(item.key, false)}
      >
        <TopBarButton>{item.label}</TopBarButton>
        <DropdownMenu $visible={openDropdownId === item.key}>
          {item.dropdownItems.map((dropdownItem) => (
            <DropdownItem
              key={dropdownItem.label}
              onClick={() => {
                if (dropdownItem.onClick) {
                  dropdownItem.onClick();
                } else if (dropdownItem.path) {
                  navigate(dropdownItem.path);
                }
              }}
            >
              {dropdownItem.label}
            </DropdownItem>
          ))}
        </DropdownMenu>
      </DropdownWrapper>
    ) : (
      <TopBarButton
        key={item.key}
        onClick={() => {
          if (item.onClick) {
            item.onClick();
          } else if (item.path) {
            navigate(item.path);
          }
        }}
      >
        {item.label}
      </TopBarButton>
    );

  return (
    <>
    <TopBarContainer ref={barRef}>
      <LeftCluster>
        <Logo src={gadtacLogo} alt="Gadtac Logo" onClick={() => navigate(logoLink)} />
        <BurgerWrap
          onMouseEnter={() => handleDropdownHover("burger", true)}
          onMouseLeave={() => handleDropdownHover("burger", false)}
        >
          <TopBarButton type="button" aria-label={t("nav.menu")}>
            ☰
          </TopBarButton>
          <BurgerMenu $visible={openDropdownId === "burger"}>
            {navItems.flatMap((item) =>
              item.dropdownItems
                ? item.dropdownItems.map((dropdownItem) => (
                    <DropdownItem
                      key={`${item.key}-${dropdownItem.label}`}
                      onClick={() => {
                        setOpenDropdownId(null);
                        if (dropdownItem.onClick) {
                          dropdownItem.onClick();
                        } else if (dropdownItem.path) {
                          navigate(dropdownItem.path);
                        }
                      }}
                    >
                      {dropdownItem.label}
                    </DropdownItem>
                  ))
                : [
                    <DropdownItem
                      key={item.key}
                      onClick={() => {
                        setOpenDropdownId(null);
                        if (item.onClick) {
                          item.onClick();
                        } else if (item.path) {
                          navigate(item.path);
                        }
                      }}
                    >
                      {item.label}
                    </DropdownItem>,
                  ]
            )}
            {menuItemList.map((menuItem) => (
              <DropdownItem
                key={`utility-${menuItem.key}`}
                onClick={() => {
                  setOpenDropdownId(null);
                  if (menuItem.onClick) {
                    menuItem.onClick();
                  } else if (menuItem.to) {
                    navigate(menuItem.to);
                  }
                }}
              >
                {menuItem.title ?? menuItem.key}
              </DropdownItem>
            ))}
          </BurgerMenu>
        </BurgerWrap>
        <NavButtons>{navItems.map(renderNavItem)}</NavButtons>
      </LeftCluster>

      <GlobalSearch clockText={clockText} compact={compactSearch} />

      <StatsContainer ref={statsRef}>
        {showStats && (
          <StatPills>
            <StatDisplay title={`${hearts ?? 0}`}>
              {renderHearts()}
            </StatDisplay>
            <StatDisplay>
              <CoinIcon>🪙</CoinIcon>
              {(liveCoins ?? coinCount) !== null ? liveCoins ?? coinCount : t("common.loading")}
            </StatDisplay>
            <CoinShop />
          </StatPills>
        )}
        <NotificationWrapper
          onMouseEnter={() => handleNotificationHover(true)}
          onMouseLeave={() => handleNotificationHover(false)}
        >
          <NotificationButton onClick={handleBellToggle} title={t("notifications.title")}>
            🔔
            {unreadCount > 0 && <NotificationBadge>{unreadCount}</NotificationBadge>}
          </NotificationButton>
          <NotificationDropdown $visible={showNotifications}>
            <NotificationHeader>
              <NotificationTitle>{t("notifications.title")}</NotificationTitle>
              <ClearNotificationsButton
                type="button"
                disabled={notifications.length === 0}
                onClick={handleClearNotifications}
              >
                {t("notifications.clear")}
              </ClearNotificationsButton>
            </NotificationHeader>
            <NotificationList>
              {notifications.length === 0 ? (
                <NotificationItemButton disabled>
                  {t("notifications.empty")}
                </NotificationItemButton>
              ) : (
                notifications.map((notification) => (
                  <NotificationItemButton
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <NotificationMessage>
                      {notification.message}
                    </NotificationMessage>
                    <NotificationTime>
                      {notification.timestamp
                        ? new Date(notification.timestamp).toLocaleString(language)
                        : t("notifications.noTimestamp")}
                    </NotificationTime>
                  </NotificationItemButton>
                ))
              )}
            </NotificationList>
          </NotificationDropdown>
        </NotificationWrapper>
        {rightContent}
      </StatsContainer>
    </TopBarContainer>

      <Menu>
        {menuItemList.map((item) => {
          const content = item.icon ?? item.title ?? item.key;
          if (item.to) {
            return (
              <Link key={item.key} to={item.to} title={item.title}>
                <MenuItem className={item.className}>{content}</MenuItem>
              </Link>
            );
          }

          return (
            <MenuItem
              key={item.key}
              className={item.className}
              onClick={item.onClick}
              title={item.title}
            >
              {content}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
