import { RouterProvider, createBrowserRouter } from "react-router-dom";
import Layout from "./components/layout";
import Home from "./routes/home";
import Login from "./routes/login";
import CreateAccount from "./routes/create-account";
import { createGlobalStyle, styled } from "styled-components";
import reset from "styled-reset";
import { useEffect, useState, type ReactNode } from "react";
import LoadingScreen from "./components/loading-screen";
import { auth } from "./firebase";
import CodePrinter from "./components/code-printer";
import ProtectedRoute from "./components/protected-route";
import Bonfire from "./components/bonfire";
import AcceptFriendRequest from "./components/accept-friend-request";
import Profile from "./components/profile";
import Problems from "./components/problems";
import MyPreprintsPage from "./components/mypreprints";
import GadtacGlobal from "./components/gadtac-global";
import Playground from "./components/playground";
import ProblemSets from "./components/problem-sets";
import Courses from "./components/courses";
import CoursePage from "./components/course";
import Monoids from "./components/monoid";
import CreateLocalProblem from "./components/create-local-problem";
import ViewProblem from "./components/view-local-problem";
import LocalProblemCommunity from "./components/local-problem-community";
import Notes from "./components/notes";
import Contests from "./components/contests";
import ContestPage from "./components/contest";
import RegisterContest from "./components/register-contest";
import Papers from "./components/papers";
import Challenges from "./components/challenges";
import Challenge from "./components/challenge";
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

const router = createBrowserRouter([
  {
    element: <DocumentTitle />,
    children: [
  {
    path: "/",
    element: protectedPage(<Layout />),
    children: [{ path: "", element: <Home /> }],
  },
  { path: "/notes/:projectId", element: protectedPage(<Notes />) },
  { path: "/dev/tools/code_printer", element: protectedPage(<CodePrinter />) },
  { path: "/notes", element: protectedPage(<Notes />) },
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
  { path: "/problems/:number", element: protectedPage(<Problems />) },
  {
    path: "/problems/:number/edit",
    element: protectedPage(<CreateCommunityProblem />),
  },
  { path: "/monoid/:monoidId", element: protectedAppPage(<Monoids />) },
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
    element: protectedPage(<CreateLocalProblem />),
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
  { path: "/challenges", element: protectedPage(<Challenges />) },
  {
    path: "/challenge/:challengeId",
    element: protectedPage(<Challenge />),
  },
    ],
  },
]);

const GlobalStyles = createGlobalStyle`
  ${reset};
  :root {
    --site-background:
      radial-gradient(circle at top center, rgba(26, 115, 232, 0.08), transparent 28%),
      linear-gradient(180deg, #060b17 0%, #09121f 100%);
  }
  * {
    box-sizing: border-box;
  }
  html {
    min-height: 100%;
    background: #060b17;
  }
  body {
    min-height: 100vh;
    background: var(--site-background);
    background-attachment: fixed;
    color:white;
     font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
     padding-top: 60px;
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
    background: #1d9bf0;
    border-color: #1d9bf0;
    box-shadow: 0 0 0 3px rgba(29, 155, 240, 0.18);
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
    outline: 2px solid #1d9bf0;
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
  }, []);

  return (
    <Wrapper>
      <GlobalStyles />
      <ScrollBar />
      {isLoading ? (
        <LoadingScreen />
      ) : (
        <LanguageProvider>
          <RouterProvider router={router} />
        </LanguageProvider>
      )}
    </Wrapper>
  );
}

export default App;
