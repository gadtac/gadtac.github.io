import styled from "styled-components";
import { auth, db } from "../firebase";
import { useEffect, useState } from "react";
import { useAuthState } from "react-firebase-hooks/auth";
import { Outlet } from "react-router-dom";
import { collection, getDocs, query, where, updateDoc } from "firebase/firestore";
import SideMenu from "./sidemenu";
import { addDays, kstDateKey } from "../game/economy";
import { syncStreak } from "../game/inventory";
import { syncUserProgress } from "../game/user-progress";
import { useLanguage } from "../language";

const CalendarButton = styled.button`
  margin-top: 20px;
  padding: 10px 24px;
  background-color: #006885;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.2s;
  &:hover {
    background-color: #0088a9;
  }
`;

const CalendarModal = styled.div<{ $isVisible: boolean }>`
  display: ${({ $isVisible }) => ($isVisible ? "flex" : "none")};
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: #1e1e1e;
  padding: 24px;
  border-radius: 16px;
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.4);
  flex-direction: column;
  align-items: center;
  z-index: 1000;
`;

const CalendarGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 8px;
  margin-top: 20px;
`;

const CalendarDay = styled.div<{ color: string }>`
  background-color: ${({ color }) => color};
  color: white;
  border-radius: 6px;
  padding: 10px;
  text-align: center;
  font-size: 14px;
`;

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 100vh;
  padding: 32px 96px 32px 40px;
  box-sizing: border-box;
  overflow-x: hidden;
`;

const DashboardGrid = styled.div`
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 24px;
  width: 100%;
  max-width: 1100px;
  min-height: 220px;
  margin: 32px auto 0;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;const StatusWrapper = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-start; /* center -> flex-start (상단 정렬) */
  align-items: center;
  gap: 8px; /* 필요 시 요소 간격 축소 */
  padding: 40px 24px 28px 24px; /* 상단 패딩을 줄여 텍스트 위치를 올림 */
  background-color: #1e1e1e;
  border-radius: 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 280px;
`;

const StreakDisplay = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-start; /* center -> flex-start (상단 정렬) */
  align-items: center;
  gap: 8px; /* 필요 시 요소 간격 축소 */
  padding: 40px 24px 28px 24px; /* 상단 패딩을 줄여 텍스트 위치를 올림 */
  background-color: rgb(0, 104, 133);
  border-radius: 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 280px;
`;

const StatusGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 10px;
  width: 100%;
`;

const StatusCard = styled.div<{ color: string }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: ${({ color }) => color};
  color: white;
  border-radius: 10px;
  padding: 14px 4px;
  font-size: 18px;
  font-weight: bold;
  box-sizing: border-box;
  aspect-ratio: 4 / 5;
  transition: transform 0.2s ease;

  &:hover {
    transform: translateY(-2px);
  }
`;

const DayLabel = styled.span`
  font-size: 11px;
  color: rgba(255, 255, 255, 0.85);
  margin-top: 6px;
  font-weight: normal;
`;




const StreakHeaderLabel = styled.div`
  font-size: 25px;
  font-weight: 600;
  text-align: center;
  color: rgba(255, 255, 255, 0.9);
`;
const StatusTitle = styled.div`
  color: white;
  margin: 8px 0;
  font-size: 25px;
  font-weight: 600;
  line-height: 1;
  text-align: center;
`;


const StreakNumber = styled.div`
  font-size: 72px;
  font-weight: 800;
  color: #ffac33;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  margin: 8px 0;
`;

const StreakFooterLabel = styled.div`
  font-size: 13px;
  font-weight: 500;
  text-align: center;
  color: rgba(255, 255, 255, 0.85);
`;

const FireIcon = styled.span`
  color: #ff5e00;
  filter: drop-shadow(0 0 5px #ff5e00);
  margin-right: 6px;
`;

export default function Layout() {
  const { language, t } = useLanguage();
  const [showCalendar, setShowCalendar] = useState(false);
  const [user] = useAuthState(auth);
  const [currentStreak, setCurrentStreak] = useState<number>(0);
  const [weeklyData, setWeeklyData] = useState<{ date: string; count: number; frozen: boolean }[]>([]);
  const [coinCount, setCoinCount] = useState<number | null>(null);

  useEffect(() => {
    const fetchCoinCount = async () => {
      if (!user) return;

      try {
        const usersQuery = query(collection(db, "users"), where("id", "==", auth.currentUser?.uid));
        const userSnapshot = await getDocs(usersQuery);

        if (!userSnapshot.empty) {
          const userDoc = userSnapshot.docs[0];
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setCoinCount(userData.coins ?? 0);
          } else {
            setCoinCount(0);
          }
        }
      } catch (error) {
        console.error("Error fetching coin count:", error);
        setCoinCount(0);
      }
    };

    fetchCoinCount();
  }, [user]);

  useEffect(() => {
    const fetchSolveMap = async () => {
      if (!user) return;

      try {
        const usersQuery = query(collection(db, "users"), where("id", "==", user.uid));
        const userSnapshot = await getDocs(usersQuery);
        const today = kstDateKey();
        const last7Days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

        if (!userSnapshot.empty) {
          const userDoc = userSnapshot.docs[0];
          const userData = userDoc.data();

          const updates: Record<string, any> = {};
          if (userData.solveMap == null || typeof userData.solveMap !== "object") {
            updates.solveMap = {};
          }
          if (userData.streak == null) {
            updates.streak = 0;
          }
          if (userData.coins == null) {
            updates.coins = 0;
          }

          if (Object.keys(updates).length > 0) {
            await updateDoc(userDoc.ref, updates);
          }

          const synced = await syncStreak(user.uid);
          await syncUserProgress(user.uid);
          const solveMapData = (userData.solveMap && typeof userData.solveMap === "object") ? userData.solveMap : {};
          const frozen = new Set(synced?.frozenDates || userData.frozenDates || []);
          setWeeklyData(last7Days.map((date) => ({
            date,
            count: solveMapData[date] || 0,
            frozen: frozen.has(date),
          })));
          setCurrentStreak(synced?.streak ?? userData.streak ?? 0);
        } else {
          setWeeklyData(last7Days.map((date) => ({ date, count: 0, frozen: false })));
          setCurrentStreak(0);
        }
      } catch (error) {
        console.error("Error fetching solveMap:", error);
      }
    };

    fetchSolveMap();
  }, [user]);

  const getColor = (count: number, frozen: boolean) => {
    if (frozen && count === 0) return "#3d8ea8";
    if (count === 0) return "#FF4D4D";
    if (count <= 5) return "#4D79FF";
    return "#4CAF50";
  };

  const getDayLabel = (dateString: string) => {
    const date = new Date(dateString + "T00:00:00Z");
    const locale = {
      en: "en-US",
      "zh-CN": "zh-CN",
      "zh-TW": "zh-TW",
      ko: "ko-KR",
      "ko-HJ": "ko-KR",
      ja: "ja-JP",
    }[language];
    return new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Seoul",
      weekday: "short",
    }).format(date);
  };

  return (
    <Wrapper>
      <SideMenu coinCount={coinCount} />

      <Outlet />

      <DashboardGrid>
        <StatusWrapper>
          <StatusTitle>{t("home.weekStatus")}</StatusTitle>
          <br></br>
          {weeklyData.length > 0 ? (
            <StatusGrid>
              {weeklyData.map((day) => (
                <StatusCard key={day.date} color={getColor(day.count, day.frozen)}>
                  {day.frozen && day.count === 0 ? "❄" : day.count}
                  <DayLabel>{getDayLabel(day.date)}</DayLabel>
                </StatusCard>
              ))}
            </StatusGrid>
          ) : (
            <p style={{ color: "#888", marginTop: "20px" }}>{t("home.noProblems")}</p>
          )}
        </StatusWrapper>

        <StreakDisplay>
          <StreakHeaderLabel>{t("home.currentStreak")}</StreakHeaderLabel>

          <StreakNumber>
            {currentStreak > 0 ? (
              <>
                <FireIcon>🔥</FireIcon>
                {currentStreak}
              </>
            ) : (
              "0"
            )}
          </StreakNumber>
          <br></br><StreakFooterLabel>
            {(() => {
              const todayStr = kstDateKey();
              const solvedToday = weeklyData.some(day => day.date === todayStr && day.count > 0);
              const protectedYesterday = weeklyData.some(
                (day) => day.date === addDays(todayStr, -1) && day.frozen && day.count === 0
              );

              if (currentStreak === 0) {
                return t("home.startStreak");
              } else if (solvedToday) {
                return currentStreak === 1
                  ? t("home.startedStreak")
                  : t("home.daysInRow", { count: currentStreak });
              } else if (protectedYesterday) {
                return t("home.freezeYesterday");
              } else {
                return t("home.solveToday");
              }
            })()}
          </StreakFooterLabel>
        </StreakDisplay>
      </DashboardGrid>
    </Wrapper>
  );
}
