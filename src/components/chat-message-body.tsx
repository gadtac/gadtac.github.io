import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import "katex/dist/katex.min.css";
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { DIFFICULTY_COLORS, displayDifficulty } from "../game/difficulty";
import { normalizeProblemTags } from "../game/problem-tags";
import { parseCourseItems } from "../game/courses";
import { useLanguage } from "../language";

type ProblemLink =
  | { kind: "gadtac"; number: number }
  | { kind: "local"; id: string }
  | { kind: "course"; id: string }
  | { kind: "set"; id: string };

type Preview = {
  title: string;
  difficulty: string;
  solvers: number;
  submissions: number;
  tags: string[];
  href: string;
  heading: string;
  meta?: string;
};

const Markdown = styled.div`
  color: #fff;
  font-size: 14px;
  font-family: var(--gadtac-reading-font, inherit);
  overflow-wrap: anywhere;

  p {
    margin: 0 0 8px;
  }

  a {
    color: #4ea8ff;
    text-decoration: underline;
    font-weight: 600;
  }

  a:hover {
    color: #7cc4ff;
  }

  code {
    background: #333;
    color: #ffd700;
    padding: 2px 4px;
    border-radius: 4px;
  }
`;

const Card = styled(Link)`
  display: grid;
  gap: 6px;
  margin: 8px 0;
  padding: 12px 14px;
  color: inherit;
  text-decoration: none;
  background: #171b22;
  border: 1px solid #3a4a5c;
  border-radius: 10px;
  max-width: 520px;

  &:hover {
    border-color: #5b7c99;
    background: #1c232c;
  }
`;

const CardTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  color: #f2f6fa;
  font-weight: 700;
`;

const Difficulty = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-weight: 800;
`;

const Meta = styled.div`
  color: #9eacba;
  font-size: 13px;
`;

const Tags = styled.div`
  color: #c5d6ea;
  font-size: 13px;
`;

const URL_OR_PATH =
  /https?:\/\/[^\s<>()]+|\/problems\/\d+(?:\/edit)?|\/view-local-problem\/[^\s/?#]+|\/courses\/[^\s/?#]+|\/problem-sets\?open=[^\s&?#]+/g;

const BARE_URL = /(^|[\s(])((https?:\/\/[^\s<>()]+))/g;

const previewCache = new Map<string, Preview | null>();

function parseProblemLink(raw: string): ProblemLink | null {
  const gadtac = raw.match(/\/problems\/(\d+)/);
  if (gadtac) return { kind: "gadtac", number: Number(gadtac[1]) };
  const local = raw.match(/\/view-local-problem\/([^/\s?#]+)/);
  if (local) return { kind: "local", id: decodeURIComponent(local[1]) };
  const course = raw.match(/\/courses\/([^/\s?#]+)/);
  if (course) return { kind: "course", id: decodeURIComponent(course[1]) };
  const setMatch = raw.match(/\/problem-sets\?open=([^&\s?#]+)/);
  if (setMatch) return { kind: "set", id: decodeURIComponent(setMatch[1]) };
  return null;
}

function splitContent(content: string) {
  const parts: Array<{ type: "text"; value: string } | { type: "problem"; link: ProblemLink; raw: string }> = [];
  let lastIndex = 0;
  for (const match of content.matchAll(URL_OR_PATH)) {
    const raw = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      parts.push({ type: "text", value: content.slice(lastIndex, start) });
    }
    const link = parseProblemLink(raw);
    if (link) parts.push({ type: "problem", link, raw });
    else parts.push({ type: "text", value: raw });
    lastIndex = start + raw.length;
  }
  if (lastIndex < content.length) {
    parts.push({ type: "text", value: content.slice(lastIndex) });
  }
  return parts.length > 0 ? parts : [{ type: "text" as const, value: content }];
}

function linkifyMarkdown(text: string) {
  return text.replace(BARE_URL, (full, prefix: string, url: string) => {
    if (text.includes(`](${url}`) || text.includes(`](${url})`)) return full;
    return `${prefix}[${url}](${url})`;
  });
}

function previewKey(link: ProblemLink) {
  if (link.kind === "gadtac") return `g:${link.number}`;
  if (link.kind === "local") return `l:${link.id}`;
  if (link.kind === "course") return `c:${link.id}`;
  return `s:${link.id}`;
}

async function loadPreview(link: ProblemLink): Promise<Preview | null> {
  const key = previewKey(link);
  if (previewCache.has(key)) return previewCache.get(key) ?? null;

  try {
    if (link.kind === "gadtac") {
      const snapshot = await getDocs(
        query(collection(db, "problems"), where("number", "==", link.number), limit(1))
      );
      const data = snapshot.docs[0]?.data();
      if (!data) {
        previewCache.set(key, null);
        return null;
      }
      const preview: Preview = {
        heading: String(data.number ?? link.number),
        title: String(data.name ?? "Untitled"),
        difficulty: displayDifficulty(data),
        solvers: typeof data.solvers === "number" ? data.solvers : 0,
        submissions: typeof data.submissions === "number" ? data.submissions : 0,
        tags: normalizeProblemTags(data.tags),
        href: `/problems/${link.number}`,
      };
      previewCache.set(key, preview);
      return preview;
    }

    if (link.kind === "course") {
      const snapshot = await getDoc(doc(db, "courses", link.id));
      if (!snapshot.exists()) {
        previewCache.set(key, null);
        return null;
      }
      const data = snapshot.data();
      const items = parseCourseItems(data.items);
      const preview: Preview = {
        heading: "Course",
        title: String(data.name ?? "Untitled"),
        difficulty: "",
        solvers: items.filter((item) => item.type === "note").length,
        submissions: items.filter((item) => item.type === "local").length,
        tags: [],
        href: `/courses/${encodeURIComponent(link.id)}`,
        meta: `${items.filter((item) => item.type === "note").length} notes · ${items.filter((item) => item.type === "local").length} problems`,
      };
      previewCache.set(key, preview);
      return preview;
    }

    if (link.kind === "set") {
      const snapshot = await getDoc(doc(db, "problemSets", link.id));
      if (!snapshot.exists()) {
        previewCache.set(key, null);
        return null;
      }
      const data = snapshot.data();
      const count = Array.isArray(data.problems) ? data.problems.length : 0;
      const preview: Preview = {
        heading: "Set",
        title: String(data.name ?? "Untitled"),
        difficulty: "",
        solvers: count,
        submissions: 0,
        tags: [],
        href: `/problem-sets?open=${encodeURIComponent(link.id)}`,
        meta: `${count} problems`,
      };
      previewCache.set(key, preview);
      return preview;
    }

    const snapshot = await getDoc(doc(db, "localProblems", link.id));
    if (!snapshot.exists()) {
      previewCache.set(key, null);
      return null;
    }
    const data = snapshot.data();
    const preview: Preview = {
      heading: "Local",
      title: String(data.title ?? "Untitled"),
      difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
      solvers: typeof data.numSolvers === "number" ? data.numSolvers : 0,
      submissions: typeof data.numSubmissions === "number" ? data.numSubmissions : 0,
      tags: normalizeProblemTags(data.tags),
      href: `/view-local-problem/${encodeURIComponent(link.id)}`,
    };
    previewCache.set(key, preview);
    return preview;
  } catch {
    previewCache.set(key, null);
    return null;
  }
}

function ProblemCard({ link }: { link: ProblemLink }) {
  const { t } = useLanguage();
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  const cacheKey = previewKey(link);

  useEffect(() => {
    let alive = true;
    void loadPreview(link).then((next) => {
      if (alive) setPreview(next);
    });
    return () => {
      alive = false;
    };
  }, [cacheKey, link]);

  if (preview === undefined) return null;
  if (!preview) return null;

  const color = DIFFICULTY_COLORS[preview.difficulty] || "#ffffff";
  return (
    <Card to={preview.href}>
      <CardTitle>
        <span>
          {preview.heading} - {preview.title}
        </span>
        {preview.difficulty ? (
          <Difficulty $color={color}>({preview.difficulty})</Difficulty>
        ) : null}
      </CardTitle>
      <Meta>
        {preview.meta
          ? preview.meta
          : `${t("chat.solvers", { count: preview.solvers })} · ${t("chat.submissions", { count: preview.submissions })}`}
      </Meta>
      {preview.tags.length > 0 && (
        <Tags>
          {t("chat.tags")}: {preview.tags.join(", ")}
        </Tags>
      )}
    </Card>
  );
}

export function ChatMessageBody({ content }: { content: string }) {
  const parts = splitContent(content);
  const onlyProblem = parts.length === 1 && parts[0].type === "problem";

  return (
    <div>
      {parts.map((part, index) => {
        if (part.type === "problem") {
          return <ProblemCard key={`p-${index}`} link={part.link} />;
        }
        const text = part.value.trim();
        if (!text || (onlyProblem && !text)) return null;
        return (
          <Markdown key={`t-${index}`}>
            <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]}>
              {linkifyMarkdown(part.value)}
            </ReactMarkdown>
          </Markdown>
        );
      })}
    </div>
  );
}
