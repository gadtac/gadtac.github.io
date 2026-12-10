import type { TranslationKey } from "../language";

export type SiteKind =
  | "problem"
  | "local"
  | "note"
  | "course"
  | "set"
  | "profile"
  | "badges"
  | "gamma"
  | "monoid"
  | "contest"
  | "page";

export type SiteResource =
  | { type: "problem"; number: number }
  | { type: "local"; id: string }
  | { type: "note"; id: string }
  | { type: "course"; id: string }
  | { type: "set"; id: string }
  | { type: "profile"; id: string }
  | {
      type: "gamma";
      gammaId: string;
      forumId?: string;
      postId?: string;
      chatId?: string;
    }
  | { type: "contest"; id: string };

export type SiteLink = {
  href: string;
  kind: SiteKind;
  kindText: string;
  labelKey?: TranslationKey;
  color: string;
  resource?: SiteResource;
};

type MdNode = {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
};

const SITE_HOSTS = new Set(["gadtac-88819.web.app", "gadtac-88819.firebaseapp.com"]);

const PATH_TOKEN =
  /https?:\/\/[^\s<>()]+|(?:^|[\s(])(\/(?:notes|problems|view-local-problem|courses|problem-sets|profile|badges|gammas|monoid|contest|contests|papers|playground|gadtac-global|bonfire|announcements|blog|settings|local-problem-community)(?:\/[^\s<>()]*)?(?:\?[^\s<>()]*)?)/g;

function decodePart(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function allowedHost(host: string) {
  const normalized = host.toLowerCase();
  if (SITE_HOSTS.has(normalized)) return true;
  if (normalized.startsWith("localhost")) return true;
  if (normalized.startsWith("127.0.0.1")) return true;
  if (typeof window !== "undefined" && normalized === window.location.host.toLowerCase()) return true;
  return false;
}

function pageLink(pathname: string, search: string, hash: string): SiteLink | null {
  const path = `${pathname}${search}${hash}`;
  if (pathname === "/papers") {
    return { href: path, kind: "page", kindText: "Papers", color: "#84cc16" };
  }
  if (pathname === "/playground") {
    return { href: path, kind: "page", kindText: "Playground", color: "#22d3ee" };
  }
  if (pathname === "/gadtac-global") {
    return { href: path, kind: "page", kindText: "Global", color: "#38bdf8" };
  }
  if (pathname === "/bonfire") {
    return { href: path, kind: "page", kindText: "Bonfire", color: "#fb7185" };
  }
  if (pathname === "/settings") {
    return { href: path, kind: "page", kindText: "Settings", labelKey: "title.settings", color: "#9eacba" };
  }
  if (pathname === "/contests") {
    return { href: path, kind: "contest", kindText: "Contests", color: "#f43f5e" };
  }
  if (pathname === "/problem-sets") {
    return { href: path, kind: "set", kindText: "Problem sets", color: "#e67e22" };
  }
  if (pathname === "/courses") {
    return { href: path, kind: "course", kindText: "Courses", labelKey: "title.course", color: "#14b8a6" };
  }
  if (pathname === "/notes") {
    return { href: path, kind: "note", kindText: "Note", color: "#1d9bf0" };
  }
  if (pathname === "/local-problem-community") {
    return { href: path, kind: "local", kindText: "Local problems", labelKey: "title.localProblem", color: "#a855f7" };
  }
  const announcement = pathname.match(/^\/announcements\/([^/]+)$/);
  if (announcement) {
    return { href: path, kind: "page", kindText: "Announcement", labelKey: "title.announcement", color: "#f5c518" };
  }
  const blog = pathname.match(/^\/blog\/([^/]+)$/);
  if (blog) {
    return { href: path, kind: "page", kindText: "Blog", labelKey: "title.blog", color: "#f5c518" };
  }
  return null;
}

export function parseSiteLink(raw: string): SiteLink | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("javascript:") || trimmed.startsWith("data:")) return null;

  let pathname = "";
  let search = "";
  let hash = "";
  if (trimmed.startsWith("/")) {
    const parsed = new URL(trimmed, "https://gadtac-88819.web.app");
    pathname = parsed.pathname;
    search = parsed.search;
    hash = parsed.hash;
  } else {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (!allowedHost(parsed.host)) return null;
    pathname = parsed.pathname;
    search = parsed.search;
    hash = parsed.hash;
  }

  if (!pathname.startsWith("/") || pathname.includes("..")) return null;
  const path = `${pathname}${search}${hash}`;

  const problem = pathname.match(/^\/problems\/(\d+)(?:\/edit)?$/);
  if (problem) {
    return {
      href: path,
      kind: "problem",
      kindText: "Problem",
      labelKey: "title.problem",
      color: "#1d9bf0",
      resource: { type: "problem", number: Number(problem[1]) },
    };
  }

  const local = pathname.match(/^\/view-local-problem\/([^/]+)$/);
  if (local) {
    return {
      href: path,
      kind: "local",
      kindText: "Local problem",
      labelKey: "title.localProblem",
      color: "#a855f7",
      resource: { type: "local", id: decodePart(local[1]) },
    };
  }

  if (pathname === "/notes") {
    const localId = new URLSearchParams(search).get("localProblem");
    if (localId) {
      return {
        href: path,
        kind: "local",
        kindText: "Local problem",
        labelKey: "title.localProblem",
        color: "#a855f7",
        resource: { type: "local", id: decodePart(localId) },
      };
    }
  }

  const note = pathname.match(/^\/notes\/([^/]+)$/);
  if (note) {
    return {
      href: path,
      kind: "note",
      kindText: "Note",
      color: "#1d9bf0",
      resource: { type: "note", id: decodePart(note[1]) },
    };
  }

  const course = pathname.match(/^\/courses\/([^/]+)$/);
  if (course) {
    return {
      href: path,
      kind: "course",
      kindText: "Course",
      labelKey: "title.course",
      color: "#14b8a6",
      resource: { type: "course", id: decodePart(course[1]) },
    };
  }

  if (pathname === "/problem-sets") {
    const setId = new URLSearchParams(search).get("open");
    if (setId) {
      return {
        href: path,
        kind: "set",
        kindText: "Problem set",
        color: "#e67e22",
        resource: { type: "set", id: decodePart(setId) },
      };
    }
  }

  const profile = pathname.match(/^\/profile(?:\/([^/]+))?$/);
  if (profile) {
    return {
      href: path,
      kind: "profile",
      kindText: "Profile",
      color: "#38bdf8",
      resource: profile[1] ? { type: "profile", id: decodePart(profile[1]) } : undefined,
    };
  }

  const badges = pathname.match(/^\/badges(?:\/([^/]+))?$/);
  if (badges) {
    return {
      href: path,
      kind: "badges",
      kindText: "Badges",
      color: "#f5c518",
    };
  }

  const gamma = pathname.match(
    /^\/gammas\/([^/]+)(?:\/forums\/([^/]+)(?:\/posts\/([^/]+))?)?(?:\/chats\/([^/]+))?$/
  );
  if (gamma) {
    return {
      href: path,
      kind: "gamma",
      kindText: gamma[4] ? "Chat" : gamma[3] ? "Article" : gamma[2] ? "Forum" : "Gamma",
      labelKey: gamma[4]
        ? "title.gammaChat"
        : gamma[3]
          ? "title.gammaArticle"
          : gamma[2]
            ? "title.gammaForum"
            : undefined,
      color: "#6366f1",
      resource: {
        type: "gamma",
        gammaId: decodePart(gamma[1]),
        forumId: gamma[2] ? decodePart(gamma[2]) : undefined,
        postId: gamma[3] ? decodePart(gamma[3]) : undefined,
        chatId: gamma[4] ? decodePart(gamma[4]) : undefined,
      },
    };
  }

  const monoid = pathname.match(/^\/monoid\/([^/]+)$/);
  if (monoid) {
    return {
      href: path,
      kind: "monoid",
      kindText: "Chat",
      labelKey: "title.monoid",
      color: "#22d3ee",
    };
  }

  const contest = pathname.match(/^\/contest\/([^/]+)$/);
  if (contest) {
    return {
      href: path,
      kind: "contest",
      kindText: "Contest",
      color: "#f43f5e",
      resource: { type: "contest", id: decodePart(contest[1]) },
    };
  }

  return pageLink(pathname, search, hash) ?? {
    href: path || "/",
    kind: "page",
    kindText: "GADTAC",
    color: "#9eacba",
  };
}

function nextSiteToken(value: string, from: number) {
  const slice = value.slice(from);
  PATH_TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PATH_TOKEN.exec(slice))) {
    const path = match[1];
    const raw = path ?? match[0];
    const lead = path ? match[0].length - path.length : 0;
    const trimmed = raw.replace(/[.,;:!?)]+$/, "");
    const site = parseSiteLink(trimmed);
    if (!site) continue;
    const start = from + match.index + lead;
    return { start, end: start + trimmed.length, href: site.href };
  }
  return null;
}

export function linkifySiteText(value: string): MdNode[] {
  const nodes: MdNode[] = [];
  let index = 0;
  while (index < value.length) {
    const found = nextSiteToken(value, index);
    if (!found) {
      nodes.push({ type: "text", value: value.slice(index) });
      break;
    }
    if (found.start > index) nodes.push({ type: "text", value: value.slice(index, found.start) });
    nodes.push({
      type: "link",
      url: found.href,
      children: [{ type: "text", value: found.href }],
    });
    index = found.end;
  }
  return nodes.length > 0 ? nodes : [{ type: "text", value }];
}

function rewrite(node: MdNode) {
  const children = node.children;
  if (!children) return;
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index];
    if (
      child.type === "link" ||
      child.type === "code" ||
      child.type === "inlineCode" ||
      child.type === "math" ||
      child.type === "inlineMath" ||
      child.type === "html"
    ) {
      continue;
    }
    if (child.type === "text" && typeof child.value === "string") {
      const next = linkifySiteText(child.value);
      const changed = next.length !== 1 || next[0].type !== "text" || next[0].value !== child.value;
      if (changed) children.splice(index, 1, ...next);
      continue;
    }
    rewrite(child);
  }
}

export function remarkSiteLinks() {
  return (tree: MdNode) => {
    rewrite(tree);
  };
}
