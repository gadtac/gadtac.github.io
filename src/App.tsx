import {
  Navigate,
  Outlet,
  RouterProvider,
  createBrowserRouter,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import Layout from "./components/layout";
import Home from "./routes/home";
import Login from "./routes/login";
import CreateAccount from "./routes/create-account";
import { createGlobalStyle, styled } from "styled-components";
import reset from "styled-reset";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { applyAesthetics, watchAestheticConditions } from "./game/aesthetics";
import LoadingScreen from "./components/loading-screen";
import { auth } from "./firebase";
import CodePrinter from "./components/code-printer";
import ProtectedRoute from "./components/protected-route";
import Bonfire from "./components/bonfire";
import AcceptFriendRequest from "./components/accept-friend-request";
import Profile from "./components/profile";
import BadgesPage from "./components/badges";
import Problems from "./components/problems";
import MyPreprintsPage from "./components/mypreprints";
import GadtacGlobal from "./components/gadtac-global";
import Playground from "./components/playground";
import ProblemSets from "./components/problem-sets";
import Courses from "./components/courses";
import CoursePage from "./components/course";
import Monoids from "./components/monoid";
import ViewProblem from "./components/view-local-problem";
import { LocalProblemBoardPage, OfficialProblemBoardPage } from "./components/problem-board";
import LocalProblemCommunity from "./components/local-problem-community";
import Notes from "./components/notes";
import LocalAssistant from "./components/local-assistant";
import Contests from "./components/contests";
import ContestPage from "./components/contest";
import RegisterContest from "./components/register-contest";
import Papers from "./components/papers";
import CreateProblem from "./components/create-problem";
import CreateCommunityProblem from "./components/create-community-problem";
import Gammas from "./components/gammas";
import Gamma from "./components/gamma";
import GammaForum from "./components/gamma-forum";
import GammaArticle from "./components/gamma-article";
import GammaChat from "./components/gamma-chat";
import Settings from "./components/settings";
import Admin from "./components/admin";
import AdminContests from "./components/admin-contests";
import CreateContest from "./components/create-contest";
import ScrollBar from "./components/scroll-bar";
import SiteFooter from "./components/site-footer";
import ContentPage from "./routes/content-page";
import PrivacyPolicy from "./routes/privacy-policy";
import { LanguageProvider } from "./language";
import { DocumentTitle } from "./page-title";
import { DesktopWidgetProvider } from "./components/desktop-widgets";
import { ReadingFontProvider } from "./reading-font";
const withFooter = (page: ReactNode) => (
  <>
    {page}
    <SiteFooter />
  </>
);
const protectedPage = (page: ReactNode) =>
  withFooter(<ProtectedRoute>{page}</ProtectedRoute>);
const protectedAppPage = (page: ReactNode) =>
  withFooter(<ProtectedRoute>{page}</ProtectedRoute>);

function LegacyLocalProblemEditorRedirect() {
  const { projectId } = useParams<{ projectId?: string }>();
  const [searchParams] = useSearchParams();
  const params = new URLSearchParams({ localProblem: projectId || "new" });
  const editToken = searchParams.get("edit");
  if (editToken) params.set("edit", editToken);
  return <Navigate replace to={`/notes?${params.toString()}`} />;
}

function LegacyChallengeRedirect() {
  const { challengeId } = useParams<{ challengeId?: string }>();
  return (
    <Navigate
      replace
      to={`/problems/challenge-${encodeURIComponent(challengeId || "")}`}
    />
  );
}

function ApplicationShell() {
  const embedded = window.self !== window.top;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fractalMode =
    searchParams.get("fractal") === "1" ||
    document.documentElement.dataset.fractalView === "true";

  useLayoutEffect(() => {
    if (embedded) {
      document.documentElement.dataset.widgetView = "true";
      if (fractalMode) {
        document.documentElement.dataset.fractalView = "true";
      } else {
        delete document.documentElement.dataset.fractalView;
      }
    } else {
      delete document.documentElement.dataset.widgetView;
      delete document.documentElement.dataset.fractalView;
    }
  }, [embedded, fractalMode]);

  useEffect(() => {
    if (!embedded || !fractalMode) return;
    window.parent.postMessage(
      { type: "gadtac-fractal-location", href: window.location.href },
      window.location.origin
    );
  }, [embedded, fractalMode, location.hash, location.pathname, location.search]);

  useEffect(() => {
    if (!embedded) return;
    const params = new URLSearchParams(location.search);
    let changed = false;
    if (params.get("widget") !== "1") {
      params.set("widget", "1");
      changed = true;
    }
    if (fractalMode && params.get("fractal") !== "1") {
      params.set("fractal", "1");
      changed = true;
    }
    if (!changed) return;
    navigate(`${location.pathname}?${params.toString()}${location.hash}`, {
      replace: true,
    });
  }, [embedded, fractalMode, location.hash, location.pathname, location.search, navigate]);

  return (
    <DocumentTitle>
      <DesktopWidgetProvider>
        <Outlet />
      </DesktopWidgetProvider>
    </DocumentTitle>
  );
}

const router = createBrowserRouter([
  {
    element: <ApplicationShell />,
    children: [
  {
    path: "/",
    element: protectedPage(<Layout />),
    children: [{ path: "", element: <Home /> }],
  },
  { path: "/notes/:projectId", element: protectedPage(<Notes />) },
  { path: "/dev/tools/code_printer", element: protectedPage(<CodePrinter />) },
  { path: "/notes", element: protectedPage(<Notes />) },
  { path: "/assistant", element: protectedPage(<LocalAssistant />) },
  { path: "/login", element: withFooter(<Login />) },
  { path: "/create-account", element: withFooter(<CreateAccount />) },
  { path: "/privacy-policy", element: withFooter(<PrivacyPolicy />) },
  {
    path: "/accept-friend-request/:friendId",
    element: protectedPage(<AcceptFriendRequest />),
  },
  { path: "/bonfire", element: protectedAppPage(<Bonfire />) },
  { path: "/admin", element: protectedPage(<Admin />) },
  { path: "/admin/contests", element: protectedPage(<AdminContests />) },
  { path: "/create-contest", element: protectedPage(<CreateContest />) },
  {
    path: "/gammas/:gammaId/create-contest",
    element: protectedPage(<CreateContest />),
  },
  {
    path: "/announcements/:pageId",
    element: protectedPage(<ContentPage kind="announcement" />),
  },
  {
    path: "/blog/:pageId",
    element: protectedPage(<ContentPage kind="blog" />),
  },
  {
    path: "/admin/create_problem",
    element: protectedPage(<CreateProblem />),
  },
  { path: "/profile/:uid", element: protectedPage(<Profile />) },
  { path: "/profile", element: protectedPage(<Profile />) },
  { path: "/badges/:uid", element: protectedPage(<BadgesPage />) },
  { path: "/badges", element: protectedPage(<BadgesPage />) },
  { path: "/settings", element: protectedPage(<Settings />) },
  { path: "/gadtac-global", element: protectedPage(<GadtacGlobal />) },
  { path: "/gammas", element: protectedPage(<Gammas />) },
  { path: "/gammas/:gammaId", element: protectedPage(<Gamma />) },
  {
    path: "/gammas/:gammaId/forums/:forumId",
    element: protectedPage(<GammaForum />),
  },
  {
    path: "/gammas/:gammaId/forums/:forumId/posts/:postId",
    element: protectedPage(<GammaArticle />),
  },
  {
    path: "/gammas/:gammaId/chats/:chatId",
    element: protectedPage(<GammaChat />),
  },
  { path: "/playground", element: protectedPage(<Playground />) },
  { path: "/problem-sets", element: protectedPage(<ProblemSets />) },
  { path: "/courses", element: protectedPage(<Courses />) },
  { path: "/courses/:courseId", element: protectedPage(<CoursePage />) },
  { path: "/problems/:number/board", element: protectedPage(<OfficialProblemBoardPage />) },
  { path: "/problems/:number", element: protectedPage(<Problems />) },
  {
    path: "/problems/:number/edit",
    element: protectedPage(<CreateCommunityProblem />),
  },
  { path: "/monoid/:monoidId", element: protectedAppPage(<Monoids />) },
  {
    path: "/view-local-problem/:problemID/board",
    element: protectedPage(<LocalProblemBoardPage />),
  },
  {
    path: "/view-local-problem/:problemID?",
    element: protectedPage(<ViewProblem />),
  },
  {
    path: "/local-problem-community",
    element: protectedPage(<LocalProblemCommunity />),
  },
  {
    path: "/create-local-problem/:projectId?",
    element: protectedPage(<LegacyLocalProblemEditorRedirect />),
  },
  {
    path: "/create-problem",
    element: protectedPage(<CreateCommunityProblem />),
  },
  { path: "/contests", element: protectedPage(<Contests />) },
  {
    path: "/register-contest/:contestId",
    element: protectedPage(<RegisterContest />),
  },
  {
    path: "/contest/:contestId",
    element: protectedPage(<ContestPage />),
  },
  {
    path: "/mypreprints/:userNickname",
    element: protectedPage(<MyPreprintsPage />),
  },
  { path: "/papers", element: protectedPage(<Papers />) },
  { path: "/challenges", element: protectedPage(<Navigate replace to="/playground" />) },
  {
    path: "/challenge/:challengeId",
    element: protectedPage(<LegacyChallengeRedirect />),
  },
    ],
  },
]);

applyAesthetics();

const GlobalStyles = createGlobalStyle`
  ${reset};
  :root {
    --gadtac-reading-font: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
    --site-background:
      radial-gradient(circle at top center, rgba(26, 115, 232, 0.08), transparent 28%),
      linear-gradient(180deg, #060b17 0%, #09121f 100%);
    --site-background-color: #060b17;
    --chalkboard-background: rgb(0, 57, 32);
    --editor-ink: #1e1e1e;
    --topbar-background: #2c3e50;
    --gadtac-accent: #1d9bf0;
    --gadtac-text: #ffffff;
    --gadtac-muted: #9aa4af;
    --gadtac-link: #7ec8ff;
  }
  :root[data-reading-font="academic"] {
    --gadtac-reading-font: Cambria, Georgia, 'Times New Roman', Batang, 'Songti SC', 'Yu Mincho', serif;
  }
  :root[data-reading-font="classic"] {
    --gadtac-reading-font: 'Palatino Linotype', 'Book Antiqua', Palatino, Cambria, Batang, 'Songti SC', 'Yu Mincho', serif;
  }
  * {
    box-sizing: border-box;
  }
  html {
    min-height: 100%;
    background: var(--site-background-color, #060b17);
  }
  body {
    min-height: 100vh;
    background: var(--site-background);
    background-attachment: fixed;
    color: var(--gadtac-text, white);
     font-family: var(--gadtac-reading-font);
     line-height: 1.2;
     padding-top: 60px;
  }
  :root[data-widget-view="true"] body {
    padding-top: 0;
    overscroll-behavior: contain;
  }
  :root[data-widget-view="true"] {
    overscroll-behavior: contain;
  }
  :root[data-fractal-view="true"] body {
    padding-top: 60px;
  }
  a {
    color: var(--gadtac-link, #7ec8ff);
  }
  a[href="/privacy-policy"],
  a[href$="/privacy-policy"] {
    font-weight: 700 !important;
    text-decoration: underline !important;
    text-underline-offset: 3px;
  }
  input[type="checkbox"] {
    appearance: none;
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    margin: 0;
    flex-shrink: 0;
    display: inline-grid;
    place-content: center;
    vertical-align: middle;
    border: 2px solid #6f879c;
    border-radius: 5px;
    background: #0f161d;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
  }
  input[type="checkbox"]::after {
    content: "";
    width: 10px;
    height: 6px;
    margin-bottom: 2px;
    border: solid #041018;
    border-width: 0 0 2.5px 2.5px;
    transform: rotate(-45deg) scale(0);
    transition: transform 0.12s ease;
  }
  input[type="checkbox"]:hover {
    border-color: #8aa4ba;
  }
  input[type="checkbox"]:checked {
    background: var(--gadtac-accent, #1d9bf0);
    border-color: var(--gadtac-accent, #1d9bf0);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--gadtac-accent, #1d9bf0) 18%, transparent);
  }
  input[type="checkbox"]:checked::after {
    transform: rotate(-45deg) scale(1);
  }
  input[type="checkbox"]:disabled {
    opacity: 0.45;
    cursor: not-allowed;
    box-shadow: none;
  }
  input[type="checkbox"]:focus-visible {
    outline: 2px solid var(--gadtac-accent, #1d9bf0);
    outline-offset: 2px;
  }
`;

const Wrapper = styled.div`
  width: 100%;
  min-height: 100vh;
  display: block;
`;

function App() {
  const [isLoading, setLoading] = useState(true);
  const init = async () => {
    await auth.authStateReady();
    setLoading(false);
  };
  useEffect(() => {
    init();
    return watchAestheticConditions();
  }, []);

  return (
    <Wrapper>
      <GlobalStyles />
      <ScrollBar />
      {isLoading ? (
        <LoadingScreen />
      ) : (
        <LanguageProvider>
          <ReadingFontProvider>
            <RouterProvider router={router} />
          </ReadingFontProvider>
        </LanguageProvider>
      )}
    </Wrapper>
  );
}

export default App;
