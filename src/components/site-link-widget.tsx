import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { PORTFOLIO_COLORS, PORTFOLIO_LABELS, asPortfolioKind } from "./portfolio-body";
import { useLanguage, type TranslationKey } from "../language";
import { getUserDocument } from "../user-document";
import { parseCourseItems } from "../game/courses";
import type { SiteLink } from "../game/site-link";

const PreviewMarkdown = lazy(() => import("./gadtac-markdown"));

type SiteDetails = {
  title: string;
  kindText?: string;
  color?: string;
};

const Chip = styled(Link)<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: min(100%, 380px);
  margin: 4px 8px 4px 0;
  padding: 6px 10px 6px 8px;
  border: 1px solid #314152;
  border-left: 3px solid ${({ $color }) => $color};
  border-radius: 8px;
  background: #141a21;
  color: #f2f6fa;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.3;
  text-decoration: none;
  vertical-align: middle;

  && {
    color: #f2f6fa;
    text-decoration: none;
  }

  &:hover {
    border-color: #5b7c99;
    background: #1c2430;
  }
`;

const Kind = styled.span<{ $color: string }>`
  flex: none;
  color: ${({ $color }) => $color};
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const Title = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Row = styled.span`
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  margin: 4px 8px 4px 0;
  vertical-align: middle;

  ${Chip} {
    margin: 0;
  }
`;

const PlayButton = styled.button`
  flex: none;
  width: 28px;
  height: 28px;
  margin-left: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 999px;
  background: #16a34a;
  color: white;
  cursor: pointer;

  &:hover {
    background: #15803d;
  }
`;

const ViewButton = styled.button`
  flex: none;
  margin-left: 6px;
  padding: 6px 10px;
  border: 1px solid #3b82f6;
  border-radius: 999px;
  background: #172033;
  color: #dbeafe;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;

  &:hover {
    background: #1e3a5f;
  }
`;

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);
`;

const Panel = styled.div`
  width: min(960px, 100%);
  max-height: min(78vh, 760px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid #314152;
  border-radius: 12px;
  background: #121820;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
`;

const PanelBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: #f8fafc;
  font-weight: 800;
`;

const Scroll = styled.div`
  min-height: 0;
  max-height: 320px;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid #243140;
  border-radius: 8px;
  background: #0d1218;
  color: #e8edf2;
`;

const Frame = styled.iframe`
  width: 100%;
  height: min(68vh, 640px);
  border: 1px solid #243140;
  border-radius: 8px;
  background: #060b17;
`;

const PreviewList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`;

const PreviewItem = styled.li`
  padding: 8px 0;
  border-bottom: 1px solid #243140;

  a {
    color: #93c5fd;
    font-weight: 700;
    text-decoration: none;
  }
`;

type PreviewItemLink = { title: string; href: string };

type WidgetPreview =
  | { mode: "markdown"; text: string }
  | { mode: "list"; items: PreviewItemLink[] };

const cache = new Map<string, Promise<SiteDetails | null>>();

function textValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

async function readDetails(link: SiteLink): Promise<SiteDetails | null> {
  const resource = link.resource;
  if (!resource) return null;

  if (resource.type === "problem") {
    const snapshot = await getDocs(
      query(collection(db, "problems"), where("number", "==", resource.number), limit(1))
    );
    const name = textValue(snapshot.docs[0]?.data()?.name);
    return name ? { title: name } : null;
  }

  if (resource.type === "local") {
    const snapshot = await getDoc(doc(db, "localProblems", resource.id));
    const title = textValue(snapshot.data()?.title);
    return title ? { title } : null;
  }

  if (resource.type === "note") {
    const snapshot = await getDoc(doc(db, "notebooks", resource.id));
    const data = snapshot.data();
    const title = textValue(data?.title);
    if (!snapshot.exists()) return null;
    const kind = asPortfolioKind(data?.kind);
    return {
      title: title || "Untitled",
      kindText: PORTFOLIO_LABELS[kind],
      color: PORTFOLIO_COLORS[kind],
    };
  }

  if (resource.type === "course") {
    const snapshot = await getDoc(doc(db, "courses", resource.id));
    const title = textValue(snapshot.data()?.name);
    return title ? { title } : null;
  }

  if (resource.type === "set") {
    const snapshot = await getDoc(doc(db, "problemSets", resource.id));
    const title = textValue(snapshot.data()?.name);
    return title ? { title } : null;
  }

  if (resource.type === "profile") {
    const snapshot = await getUserDocument(resource.id);
    const title = textValue(snapshot?.data()?.nickname);
    return title ? { title } : null;
  }

  if (resource.type === "contest") {
    const snapshot = await getDoc(doc(db, "contests", resource.id));
    const title = textValue(snapshot.data()?.title);
    return title ? { title } : null;
  }

  const gammaSnap = await getDoc(doc(db, "gammas", resource.gammaId));
  const gammaName = textValue(gammaSnap.data()?.name);
  if (resource.chatId) {
    const chatSnap = await getDoc(doc(db, "gammas", resource.gammaId, "chats", resource.chatId));
    const title = textValue(chatSnap.data()?.name) || gammaName;
    return title ? { title } : null;
  }
  if (resource.forumId && resource.postId) {
    const postSnap = await getDoc(
      doc(db, "gammas", resource.gammaId, "forums", resource.forumId, "posts", resource.postId)
    );
    const title = textValue(postSnap.data()?.title) || gammaName;
    return title ? { title } : null;
  }
  if (resource.forumId) {
    const forumSnap = await getDoc(doc(db, "gammas", resource.gammaId, "forums", resource.forumId));
    const title = textValue(forumSnap.data()?.name) || gammaName;
    return title ? { title } : null;
  }
  return gammaName ? { title: gammaName } : null;
}

function loadDetails(link: SiteLink) {
  if (!link.resource) return Promise.resolve(null);
  const key = `${link.kind}:${link.href.split("#")[0]}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = readDetails(link).catch(() => null);
  cache.set(key, pending);
  return pending;
}

function rawHint(hint: string, link: SiteLink) {
  const trimmed = hint.trim();
  if (!trimmed) return true;
  if (trimmed === link.href) return true;
  if (trimmed.startsWith("/") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) return true;
  return false;
}

function problemSetItems(raw: unknown): PreviewItemLink[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const data = entry as Record<string, unknown>;
    const title = textValue(data.title) || "Untitled";
    const id = textValue(data.id);
    if (data.source === "local" && id) return [{ title, href: `/view-local-problem/${id}` }];
    const number = typeof data.number === "number" ? data.number : Number(data.number);
    if (Number.isFinite(number) && number > 0) return [{ title, href: `/problems/${number}` }];
    return [{ title, href: "" }];
  });
}

async function loadPreview(link: SiteLink): Promise<WidgetPreview> {
  const resource = link.resource;
  if (!resource) return { mode: "markdown", text: "" };
  if (resource.type === "note") {
    const snapshot = await getDoc(doc(db, "notebooks", resource.id));
    const data = snapshot.data() ?? {};
    const pages = Array.isArray(data.pages)
      ? data.pages.filter((page): page is string => typeof page === "string" && page.trim().length > 0)
      : [];
    return { mode: "markdown", text: pages.join("\n\n---\n\n") || textValue(data.context) };
  }
  if (resource.type === "local") {
    const snapshot = await getDoc(doc(db, "localProblems", resource.id));
    return { mode: "markdown", text: textValue(snapshot.data()?.context) };
  }
  if (resource.type === "course") {
    const snapshot = await getDoc(doc(db, "courses", resource.id));
    return {
      mode: "list",
      items: parseCourseItems(snapshot.data()?.items).map((item) => ({
        title: item.title,
        href: item.type === "note" ? `/notes/${item.id}` : `/view-local-problem/${item.id}`,
      })),
    };
  }
  if (resource.type === "set") {
    const snapshot = await getDoc(doc(db, "problemSets", resource.id));
    return { mode: "list", items: problemSetItems(snapshot.data()?.problems) };
  }
  return { mode: "markdown", text: "" };
}

function placeholder(link: SiteLink, hint: string) {
  if (!rawHint(hint, link)) return hint.trim();
  if (link.resource?.type === "problem") return `#${link.resource.number}`;
  const tail = decodeURIComponent(link.href.split("?")[0].split("/").filter(Boolean).pop() || "");
  if (!tail || tail.toLowerCase() === link.kindText.toLowerCase()) return link.kindText;
  return tail;
}

export default function SiteLinkWidget({ link, hint = "" }: { link: SiteLink; hint?: string }) {
  const { t } = useLanguage();
  const [details, setDetails] = useState<SiteDetails | null>(null);
  const [open, setOpen] = useState<"play" | "view" | null>(null);
  const [preview, setPreview] = useState<WidgetPreview | null>(null);
  const [previewError, setPreviewError] = useState("");

  const href = link.href;
  const playable = link.resource?.type === "problem" || link.resource?.type === "local";
  useEffect(() => {
    let alive = true;
    void loadDetails(link).then((next) => {
      if (alive) setDetails(next);
    });
    return () => {
      alive = false;
    };
  }, [href]);

  useEffect(() => {
    if (open !== "view") return;
    let alive = true;
    setPreview(null);
    setPreviewError("");
    void loadPreview(link)
      .then((next) => {
        if (alive) setPreview(next);
      })
      .catch(() => {
        if (alive) setPreviewError(t("widget.empty"));
      });
    return () => {
      alive = false;
    };
  }, [open, href, t]);

  const kind = details?.kindText || (link.labelKey ? t(link.labelKey as TranslationKey) : link.kindText);
  const title =
    !rawHint(hint, link) ? hint.trim() : details?.title || placeholder(link, hint);
  const color = details?.color || link.color;
  const previewItems = preview?.mode === "list" ? preview.items : [];
  const previewText = preview?.mode === "markdown" ? preview.text : "";

  return (
    <Row>
      <Chip to={link.href} $color={color} title={title}>
        <Kind $color={color}>{kind}</Kind>
        {title.toLowerCase() === kind.toLowerCase() ? null : <Title>{title}</Title>}
      </Chip>
      {playable ? (
        <PlayButton type="button" aria-label={t("widget.play")} title={t("widget.play")} onClick={() => setOpen("play")}>
          <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
            <path d="M1 1.2 L9 6 L1 10.8 Z" fill="currentColor" />
          </svg>
        </PlayButton>
      ) : (
        <ViewButton type="button" onClick={() => setOpen("view")}>
          {t("widget.view")}
        </ViewButton>
      )}
      {open ? (
        <Backdrop onMouseDown={() => setOpen(null)}>
          <Panel role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
            <PanelBar>
              <span>{title}</span>
              <ViewButton type="button" onClick={() => setOpen(null)}>
                {t("widget.close")}
              </ViewButton>
            </PanelBar>
            {open === "play" ? (
              <Frame src={link.href} title={title} />
            ) : (
              <Scroll>
                {previewError ? (
                  previewError
                ) : !preview ? (
                  t("widget.loading")
                ) : preview.mode === "list" ? (
                  previewItems.length === 0 ? (
                    t("widget.empty")
                  ) : (
                    <PreviewList>
                      {previewItems.map((item) => (
                        <PreviewItem key={`${item.href}:${item.title}`}>
                          {item.href ? <Link to={item.href}>{item.title}</Link> : item.title}
                        </PreviewItem>
                      ))}
                    </PreviewList>
                  )
                ) : previewText ? (
                  <Suspense fallback={t("widget.loading")}>
                    <PreviewMarkdown>{previewText}</PreviewMarkdown>
                  </Suspense>
                ) : (
                  t("widget.empty")
                )}
              </Scroll>
            )}
          </Panel>
        </Backdrop>
      ) : null}
    </Row>
  );
}
