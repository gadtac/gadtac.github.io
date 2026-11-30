import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useLanguage, type TranslationKey } from "./language";

const SITE = "GADTAC";

const TitleOverrideContext = createContext<(title: string | null) => void>(() => undefined);

function siteTitle(...parts: Array<string | number | null | undefined>) {
  const cleaned = parts.map((part) => String(part ?? "").trim()).filter(Boolean);
  return cleaned.length > 0 ? `${cleaned.join(" · ")} · ${SITE}` : SITE;
}

export function usePageTitle(...parts: Array<string | number | null | undefined>) {
  const setOverride = useContext(TitleOverrideContext);
  const title = siteTitle(...parts);
  const hasDetail = parts.some((part) => String(part ?? "").trim());

  useEffect(() => {
    setOverride(hasDetail ? title : null);
    return () => setOverride(null);
  }, [hasDetail, setOverride, title]);
}

function titleFromPath(pathname: string, t: (key: TranslationKey) => string) {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (path === "/") return SITE;
  if (path === "/login") return siteTitle(t("auth.login"));
  if (path === "/create-account") return siteTitle(t("auth.createAccount"));
  if (path === "/privacy-policy") return siteTitle(t("legal.privacyPolicy"));
  if (path === "/playground") return siteTitle(t("footer.problems"));
  if (path === "/problem-sets") return siteTitle(t("footer.problemSets"));
  if (path === "/courses") return siteTitle(t("footer.courses"));
  if (path === "/create-local-problem" || /^\/create-local-problem\/[^/]+$/.test(path)) {
    return siteTitle(t("footer.createLocal"));
  }
  if (path === "/create-problem") return siteTitle(t("footer.createGadtac"));
  if (path === "/notes") return siteTitle(t("footer.notes"));
  if (path === "/papers") return siteTitle(t("footer.papers"));
  if (path === "/challenges") return siteTitle(t("footer.challenges"));
  if (path === "/contests") return siteTitle(t("footer.contests"));
  if (path === "/bonfire") return siteTitle(t("footer.bonfire"));
  if (path === "/gadtac-global") return siteTitle(t("footer.gadtacGlobal"));
  if (path === "/gammas") return siteTitle(t("footer.gammas"));
  if (path === "/profile") return siteTitle(t("footer.profile"));
  if (path === "/settings") return siteTitle(t("title.settings"));
  if (path === "/admin") return siteTitle(t("title.admin"));
  if (path === "/admin/contests") return siteTitle(t("title.adminContests"));
  if (path === "/create-contest") return siteTitle(t("title.createContest"));
  if (path === "/admin/create_problem") return siteTitle(t("footer.createGadtac"));
  if (path === "/dev/tools/code_printer") return siteTitle(t("title.codePrinter"));

  if (/^\/notes\/[^/]+$/.test(path)) return siteTitle(t("footer.notes"));
  if (/^\/courses\/[^/]+$/.test(path)) return siteTitle(t("footer.courses"));
  if (/^\/profile\/[^/]+$/.test(path)) return siteTitle(t("footer.profile"));
  if (/^\/problems\/\d+$/.test(path)) return siteTitle(t("title.problem"));
  if (/^\/problems\/\d+\/edit$/.test(path)) return siteTitle(t("title.editProblem"));
  if (/^\/view-local-problem(?:\/[^/]+)?$/.test(path)) return siteTitle(t("title.localProblem"));
  if (/^\/monoid\/[^/]+$/.test(path)) return siteTitle(t("title.monoid"));
  if (/^\/challenge\/[^/]+$/.test(path)) return siteTitle(t("footer.challenges"));
  if (/^\/challenges$/.test(path)) return siteTitle(t("footer.challenges"));
  if (/^\/contest\/[^/]+$/.test(path)) return siteTitle(t("footer.contests"));
  if (/^\/register-contest\/[^/]+$/.test(path)) return siteTitle(t("title.registerContest"));
  if (/^\/mypreprints\/[^/]+$/.test(path)) return siteTitle(t("title.myPreprints"));
  if (/^\/accept-friend-request\/[^/]+$/.test(path)) return siteTitle(t("title.friendRequest"));
  if (/^\/announcements\/[^/]+$/.test(path)) return siteTitle(t("title.announcement"));
  if (/^\/blog\/[^/]+$/.test(path)) return siteTitle(t("title.blog"));
  if (/^\/gammas\/[^/]+\/create-contest$/.test(path)) return siteTitle(t("title.createContest"));
  if (/^\/gammas\/[^/]+$/.test(path)) return siteTitle(t("footer.gammas"));
  if (/^\/gammas\/[^/]+\/forums\/[^/]+$/.test(path)) return siteTitle(t("title.gammaForum"));
  if (/^\/gammas\/[^/]+\/forums\/[^/]+\/posts\/[^/]+$/.test(path)) {
    return siteTitle(t("title.gammaArticle"));
  }
  if (/^\/gammas\/[^/]+\/chats\/[^/]+$/.test(path)) return siteTitle(t("title.gammaChat"));

  return SITE;
}

export function DocumentTitle({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const { t } = useLanguage();
  const [path, setPath] = useState(location.pathname);
  const [override, setOverride] = useState<string | null>(null);
  if (location.pathname !== path) {
    setPath(location.pathname);
    setOverride(null);
  }
  const routeTitle = titleFromPath(location.pathname, t);

  useEffect(() => {
    document.title = override || routeTitle;
  }, [override, routeTitle]);

  return (
    <TitleOverrideContext.Provider value={setOverride}>
      {children ?? <Outlet />}
    </TitleOverrideContext.Provider>
  );
}
