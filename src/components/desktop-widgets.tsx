import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { auth, db } from "../firebase";
import { useLanguage } from "../language";
import {
  emptyPortfolioOrganization,
  parsePortfolioOrganization,
  portfolioWorkKey,
  type PortfolioOrganization,
} from "../game/portfolio-folders";

type WidgetType = "fractal" | "projects" | "problem" | "random" | "whiteboard";

type WidgetWindowState = {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  viewUrl?: string;
  viewTitle?: string;
};

type WidgetContextValue = {
  toggleLauncher: () => void;
};

const WidgetContext = createContext<WidgetContextValue | null>(null);
const STORAGE_PREFIX = "gadtac.desktop-widgets.v1";

const Layer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 11000;
  pointer-events: none;
`;

const Launcher = styled.div`
  position: fixed;
  top: 80px;
  right: 84px;
  width: min(300px, calc(100vw - 32px));
  padding: 14px;
  border: 1px solid #53677b;
  border-radius: 18px;
  background: rgba(25, 38, 51, 0.97);
  color: #f5f8fc;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.42);
  pointer-events: auto;
  backdrop-filter: blur(16px);
`;

const LauncherTitle = styled.div`
  margin: 0 0 12px;
  color: #9db1c5;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

const LauncherGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
`;

const LauncherButton = styled.button`
  display: flex;
  min-height: 82px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  border: 1px solid #34495e;
  border-radius: 14px;
  background: linear-gradient(145deg, #25394c, #1a2a3a);
  color: #f5f8fc;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, transform 0.15s ease, background 0.15s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: #69b7f5;
    background: linear-gradient(145deg, #2d4b65, #21384d);
  }
`;

const LauncherGlyph = styled.span`
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 9px;
  background: #1d9bf0;
  color: white;
  font-size: 17px;
  font-weight: 800;
`;

const LauncherLabel = styled.span`
  font-size: 13px;
  font-weight: 700;
`;

const StorageNotice = styled.p`
  margin: 10px 2px 0;
  color: #ffb4a9;
  font-size: 12px;
  line-height: 1.4;
`;

const FloatingWindow = styled.section<{
  $x: number;
  $y: number;
  $width: number;
  $height: number;
  $zIndex: number;
}>`
  position: fixed;
  left: ${(props) => props.$x}px;
  top: ${(props) => props.$y}px;
  z-index: ${(props) => props.$zIndex};
  display: flex;
  width: ${(props) => props.$width}px;
  height: ${(props) => props.$height}px;
  min-width: 290px;
  min-height: 220px;
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 76px);
  flex-direction: column;
  overflow: hidden;
  resize: both;
  border: 1px solid #53677b;
  border-radius: 15px;
  background: #101923;
  color: #f5f8fc;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.46);
  pointer-events: auto;
  box-sizing: border-box;

  @media (max-width: 600px) {
    min-width: 0;
    min-height: 0;
    width: calc(100vw - 20px);
    height: min(68vh, 620px);
  }
`;

const WindowHeader = styled.header`
  display: flex;
  min-height: 42px;
  align-items: center;
  gap: 9px;
  padding: 0 10px 0 12px;
  border-bottom: 1px solid #2e4052;
  background: linear-gradient(180deg, #25394c, #1b2b3b);
  cursor: grab;
  touch-action: none;
  user-select: none;

  &:active {
    cursor: grabbing;
  }
`;

const WindowAppIcon = styled.span`
  display: grid;
  width: 23px;
  height: 23px;
  flex: 0 0 23px;
  place-items: center;
  border-radius: 7px;
  background: #1d9bf0;
  color: white;
  font-size: 12px;
  font-weight: 800;
`;

const WindowTitle = styled.div`
  overflow: hidden;
  flex: 1;
  color: #f3f7fb;
  font-size: 13px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WindowClose = styled.button`
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #d7e1eb;
  cursor: pointer;
  font-size: 20px;
  line-height: 1;

  &:hover {
    background: #cf4854;
    color: white;
  }
`;

const WindowBody = styled.div`
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
`;

const Content = styled.div`
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
  padding: 14px;
  color: #e8eef5;
`;

const ContentHeading = styled.h3`
  margin: 0;
  font-size: 16px;
`;

const Muted = styled.p`
  margin: 0;
  color: #a7b5c3;
  font-size: 12px;
  line-height: 1.45;
`;

const ActionButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 7px 11px;
  border: 1px solid #3c5267;
  border-radius: 9px;
  background: #263b4f;
  color: #f5f8fc;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: #31516d;
    border-color: #5da9e4;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
`;

const SearchInput = styled.input`
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid #3c5267;
  border-radius: 10px;
  outline: none;
  background: #121e29;
  color: #f5f8fc;
  font: inherit;
  font-size: 13px;

  &:focus {
    border-color: #1d9bf0;
    box-shadow: 0 0 0 2px rgba(29, 155, 240, 0.2);
  }
`;

const EntryList = styled.div`
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 7px;
  overflow: auto;
`;

const EntryButton = styled.button`
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 10px 11px;
  border: 1px solid #304558;
  border-radius: 10px;
  background: #1b2a38;
  color: #f5f8fc;
  cursor: pointer;
  text-align: left;

  &:hover {
    border-color: #4ea8e8;
    background: #223b50;
  }
`;

const EntryName = styled.span`
  overflow: hidden;
  width: 100%;
  font-size: 13px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const EntryKind = styled.span`
  color: #94a8ba;
  font-size: 11px;
`;

const ProjectFolderHeading = styled.div`
  padding: 5px 2px 0;
  color: #a9c5df;
  font-size: 12px;
  font-weight: 800;
`;

const DetailToolbar = styled.div`
  display: flex;
  min-height: 42px;
  align-items: center;
  padding: 6px 9px;
  border-bottom: 1px solid #2e4052;
  background: #172431;
`;

const FractalToolbar = styled.form`
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 8px;
  padding: 6px 9px;
  border-bottom: 1px solid #2e4052;
  background: #172431;
`;

const FractalAddressInput = styled(SearchInput)`
  flex: 1;
  padding: 8px 10px;
`;

const DetailFrame = styled.iframe`
  width: 100%;
  min-height: 0;
  flex: 1;
  border: 0;
  background: #060b17;
  overscroll-behavior: contain;
`;

const BoardTools = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
`;

const BoardSelect = styled.select`
  min-height: 34px;
  padding: 6px 8px;
  border: 1px solid #3c5267;
  border-radius: 9px;
  background: #121e29;
  color: #f5f8fc;
  font: inherit;
  font-size: 12px;
`;

const BoardArea = styled.div`
  position: relative;
  min-height: 120px;
  flex: 1;
  overflow: hidden;
  border: 1px solid #d5deea;
  border-radius: 10px;
  background-color: #f7f9fc;
  background-image:
    linear-gradient(rgba(67, 93, 125, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(67, 93, 125, 0.08) 1px, transparent 1px);
  background-size: 24px 24px;
  touch-action: none;
`;

const BoardCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
`;

const BoardLabel = styled.div<{ $x: number; $y: number }>`
  position: absolute;
  left: ${(props) => props.$x * 100}%;
  top: ${(props) => props.$y * 100}%;
  max-width: 70%;
  padding: 3px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.76);
  color: #17283a;
  font-size: 14px;
  line-height: 1.35;
  overflow-wrap: anywhere;
  pointer-events: none;

  p {
    margin: 0;
  }

  .katex {
    color: #17283a;
  }
`;

const ErrorText = styled.p`
  margin: 0;
  color: #ffaaa2;
  font-size: 12px;
  line-height: 1.45;
`;

const RandomRange = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
`;

const RandomField = styled.label`
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
  color: #a7b5c3;
  font-size: 12px;
  font-weight: 600;
`;

const RandomResult = styled.output`
  display: grid;
  min-height: 92px;
  place-items: center;
  border: 1px solid #304558;
  border-radius: 12px;
  background: #121e29;
  color: #f5f8fc;
  font-size: 32px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
`;

function isWidgetType(value: unknown): value is WidgetType {
  return value === "fractal" || value === "projects" || value === "problem" ||
    value === "random" || value === "whiteboard";
}

function loadWindows(raw: string | null): WidgetWindowState[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("Saved widget data is not a list.");
  }

  return parsed.flatMap((item): WidgetWindowState[] => {
    if (typeof item !== "object" || item === null) return [];
    const saved = item as Record<string, unknown>;
    if (
      typeof saved.id !== "string" ||
      !isWidgetType(saved.type) ||
      typeof saved.x !== "number" ||
      !Number.isFinite(saved.x) ||
      typeof saved.y !== "number" ||
      !Number.isFinite(saved.y) ||
      typeof saved.width !== "number" ||
      !Number.isFinite(saved.width) ||
      typeof saved.height !== "number" ||
      !Number.isFinite(saved.height) ||
      typeof saved.zIndex !== "number" ||
      !Number.isFinite(saved.zIndex)
    ) {
      return [];
    }

    return [
      {
        id: saved.id,
        type: saved.type,
        x: saved.x,
        y: saved.y,
        width: saved.width,
        height: saved.height,
        zIndex: saved.zIndex,
        ...(typeof saved.viewUrl === "string" ? { viewUrl: saved.viewUrl } : {}),
        ...(typeof saved.viewTitle === "string" ? { viewTitle: saved.viewTitle } : {}),
      },
    ];
  });
}

function defaultSize(type: WidgetType) {
  switch (type) {
    case "fractal":
      return { width: 820, height: 620 };
    case "projects":
      return { width: 380, height: 500 };
    case "problem":
      return { width: 460, height: 560 };
    case "random":
      return { width: 340, height: 320 };
    case "whiteboard":
      return { width: 780, height: 560 };
  }
}

export function useDesktopWidgets() {
  const context = useContext(WidgetContext);
  if (!context) {
    throw new Error("useDesktopWidgets must be used within DesktopWidgetProvider.");
  }
  return context;
}

export function DesktopWidgetProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const embedded = window.self !== window.top;
  const fractalMode =
    embedded &&
    (new URLSearchParams(window.location.search).get("fractal") === "1" ||
      document.documentElement.dataset.fractalView === "true");
  const [userId, setUserId] = useState(auth.currentUser?.uid ?? "guest");
  const storageKey = `${STORAGE_PREFIX}.${userId}`;
  const [windows, setWindows] = useState<WidgetWindowState[]>([]);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const nextZIndex = useRef(11020);
  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  useEffect(() => {
    if (embedded) return;
    return onAuthStateChanged(auth, (user) => {
        setUserId(user?.uid ?? "guest");
    });
  }, [embedded]);

  useEffect(() => {
    if (embedded) {
      if (!fractalMode) setWindows([]);
      setLoadedKey(storageKey);
      return;
    }
    try {
      const saved = loadWindows(window.localStorage.getItem(storageKey));
      setWindows(saved);
      nextZIndex.current =
        Math.max(11020, ...saved.map((widget) => widget.zIndex + 1));
      setStorageError(null);
    } catch (error) {
      console.error("Could not load saved desktop widgets:", error);
      setWindows([]);
      setStorageError(t("widgets.storageLoadError"));
    }
    setLoadedKey(storageKey);
  }, [embedded, fractalMode, storageKey, t]);

  useEffect(() => {
    if (embedded || loadedKey !== storageKey) return;
    const timeout = window.setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(windows));
      } catch (error) {
        console.error("Could not save desktop widgets:", error);
        setStorageError(t("widgets.storageSaveError"));
      }
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [embedded, loadedKey, storageKey, t, windows]);

  useEffect(() => {
    if (embedded) return;
    const flushLayout = () => {
      if (loadedKey !== storageKey) return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(windowsRef.current));
      } catch (error) {
        console.error("Could not save desktop widgets while leaving the page:", error);
      }
    };
    window.addEventListener("pagehide", flushLayout);
    return () => window.removeEventListener("pagehide", flushLayout);
  }, [embedded, loadedKey, storageKey]);

  const toggleLauncher = useCallback(() => {
    if (embedded && !fractalMode) return;
    setLauncherOpen((open) => !open);
  }, [embedded, fractalMode]);

  const addWidget = (type: WidgetType) => {
    const size = defaultSize(type);
    const offset = (windows.length % 6) * 28;
    const width = Math.min(size.width, Math.max(290, window.innerWidth - 24));
    const height = Math.min(size.height, Math.max(220, window.innerHeight - 92));
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setWindows((current) => [
      ...current,
      {
        id,
        type,
        x: Math.max(10, Math.min(110 + offset, window.innerWidth - width - 10)),
        y: Math.max(70, Math.min(90 + offset, window.innerHeight - height - 10)),
        width,
        height,
        zIndex: nextZIndex.current++,
      },
    ]);
    setLauncherOpen(false);
  };

  const updateWindow = (id: string, updates: Partial<WidgetWindowState>) => {
    setWindows((current) =>
      current.map((widget) => (widget.id === id ? { ...widget, ...updates } : widget))
    );
  };

  const focusWindow = (id: string) => {
    const zIndex = nextZIndex.current++;
    updateWindow(id, { zIndex });
  };

  const closeWindow = (id: string) => {
    setWindows((current) => current.filter((widget) => widget.id !== id));
  };

  const openPage = (id: string, url: string, title: string) => {
    updateWindow(id, { viewUrl: url, viewTitle: title });
  };

  const backToWidgetList = (id: string) => {
    updateWindow(id, { viewUrl: undefined, viewTitle: undefined });
  };

  const translateWindow = (id: string, x: number, y: number) => {
    setWindows((current) =>
      current.map((widget) =>
        widget.id === id
          ? {
              ...widget,
              x: Math.max(0, Math.min(x, window.innerWidth - 90)),
              y: Math.max(60, Math.min(y, window.innerHeight - 70)),
            }
          : widget
      )
    );
  };

  const updateSize = useCallback((id: string, width: number, height: number) => {
    setWindows((current) =>
      current.map((widget) =>
        widget.id === id &&
        (Math.abs(widget.width - width) > 1 || Math.abs(widget.height - height) > 1)
          ? {
              ...widget,
              width: Math.min(width, window.innerWidth - widget.x - 8),
              height: Math.min(height, window.innerHeight - widget.y - 68),
            }
          : widget
      )
    );
  }, []);

  const contextValue = { toggleLauncher };

  return (
    <WidgetContext.Provider value={contextValue}>
      {children}
      {(!embedded || fractalMode) && <Layer>
        {launcherOpen && (
          <Launcher aria-label={t("widgets.launcherTitle")}>
            <LauncherTitle>{t("widgets.launcherTitle")}</LauncherTitle>
            <LauncherGrid>
              <LauncherButton type="button" onClick={() => addWidget("fractal")}>
                <LauncherGlyph aria-hidden>G</LauncherGlyph>
                <LauncherLabel>{t("widgets.fractal")}</LauncherLabel>
              </LauncherButton>
              <LauncherButton type="button" onClick={() => addWidget("projects")}>
                <LauncherGlyph aria-hidden>▤</LauncherGlyph>
                <LauncherLabel>{t("widgets.myProjects")}</LauncherLabel>
              </LauncherButton>
              <LauncherButton type="button" onClick={() => addWidget("problem")}>
                <LauncherGlyph aria-hidden>?</LauncherGlyph>
                <LauncherLabel>{t("widgets.problem")}</LauncherLabel>
              </LauncherButton>
              <LauncherButton type="button" onClick={() => addWidget("random")}>
                <LauncherGlyph aria-hidden>⚄</LauncherGlyph>
                <LauncherLabel>{t("widgets.randomNumber")}</LauncherLabel>
              </LauncherButton>
              <LauncherButton type="button" onClick={() => addWidget("whiteboard")}>
                <LauncherGlyph aria-hidden>✎</LauncherGlyph>
                <LauncherLabel>{t("widgets.whiteboard")}</LauncherLabel>
              </LauncherButton>
            </LauncherGrid>
            {storageError && <StorageNotice role="alert">{storageError}</StorageNotice>}
          </Launcher>
        )}
        {windows.map((widget) => (
          <WidgetWindow
            key={widget.id}
            widget={widget}
            onClose={() => closeWindow(widget.id)}
            onFocus={() => focusWindow(widget.id)}
            onMove={translateWindow}
            onResize={updateSize}
            onOpenPage={openPage}
            onBackToList={backToWidgetList}
          />
        ))}
      </Layer>}
    </WidgetContext.Provider>
  );
}

function WidgetWindow({
  widget,
  onClose,
  onFocus,
  onMove,
  onResize,
  onOpenPage,
  onBackToList,
}: {
  widget: WidgetWindowState;
  onClose: () => void;
  onFocus: () => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  onOpenPage: (id: string, url: string, title: string) => void;
  onBackToList: (id: string) => void;
}) {
  const { t } = useLanguage();
  const frameRef = useRef<HTMLElement>(null);
  const titleByType: Record<WidgetType, string> = {
    fractal: t("widgets.fractal"),
    projects: t("widgets.myProjects"),
    problem: t("widgets.problem"),
    random: t("widgets.randomNumber"),
    whiteboard: t("widgets.whiteboard"),
  };
  const iconByType: Record<WidgetType, string> = {
    fractal: "G",
    projects: "▤",
    problem: "?",
    random: "⚄",
    whiteboard: "✎",
  };

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(() => {
      onResize(widget.id, frame.offsetWidth, frame.offsetHeight);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [onResize, widget.id]);

  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("button")) return;
    event.preventDefault();
    event.stopPropagation();
    onFocus();
    const startX = event.clientX;
    const startY = event.clientY;
    const originX = widget.x;
    const originY = widget.y;
    const handleMove = (moveEvent: PointerEvent) => {
      onMove(widget.id, originX + moveEvent.clientX - startX, originY + moveEvent.clientY - startY);
    };
    const stop = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  return (
    <FloatingWindow
      ref={frameRef}
      $x={widget.x}
      $y={widget.y}
      $width={widget.width}
      $height={widget.height}
      $zIndex={widget.zIndex}
      onPointerDown={onFocus}
    >
      <WindowHeader onPointerDown={startDrag}>
        <WindowAppIcon aria-hidden>{iconByType[widget.type]}</WindowAppIcon>
        <WindowTitle>{widget.viewTitle || titleByType[widget.type]}</WindowTitle>
        <WindowClose
          type="button"
          title={t("widgets.close")}
          aria-label={t("widgets.close")}
          onClick={onClose}
        >
          ×
        </WindowClose>
      </WindowHeader>
      <WindowBody>
        {widget.viewUrl ? (
          <InternalPageWidget
            url={widget.viewUrl}
            title={widget.viewTitle || ""}
            onBack={() => onBackToList(widget.id)}
          />
        ) : widget.type === "fractal" ? (
          <GadtacFractalWidget />
        ) : widget.type === "projects" ? (
          <ProjectsWidget
            onOpen={(url, title) => onOpenPage(widget.id, url, title)}
          />
        ) : widget.type === "problem" ? (
          <ProblemsWidget
            onOpen={(url, title) => onOpenPage(widget.id, url, title)}
          />
        ) : widget.type === "random" ? (
          <RandomNumberWidget />
        ) : (
          <WhiteboardWidget />
        )}
      </WindowBody>
    </FloatingWindow>
  );
}

function widgetRouteUrl(path: string) {
  try {
    const url = new URL(path, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    url.searchParams.set("widget", "1");
    return url.toString();
  } catch {
    return null;
  }
}

function InternalPageWidget({
  url,
  title,
  onBack,
}: {
  url: string;
  title: string;
  onBack: () => void;
}) {
  const { t } = useLanguage();
  const frameUrl = widgetRouteUrl(url);

  return (
    <>
      <DetailToolbar>
        <ActionButton type="button" onClick={onBack}>
          ← {t("widgets.backToList")}
        </ActionButton>
      </DetailToolbar>
      {frameUrl ? (
        <DetailFrame title={title} src={frameUrl} />
      ) : (
        <Content>
          <ErrorText role="alert">{t("widgets.invalidWidgetPage")}</ErrorText>
        </Content>
      )}
    </>
  );
}

function GadtacFractalWidget() {
  const { t } = useLanguage();
  const [address, setAddress] = useState(
    () => fractalRouteUrl("/?fractal=1") ?? `${window.location.origin}/`
  );
  const [frameUrl, setFrameUrl] = useState(
    () => fractalRouteUrl("/?fractal=1") ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) {
        return;
      }
      if (
        typeof event.data !== "object" ||
        event.data === null ||
        !("type" in event.data) ||
        event.data.type !== "gadtac-fractal-location" ||
        !("href" in event.data) ||
        typeof event.data.href !== "string"
      ) {
        return;
      }

      const nextAddress = fractalRouteUrl(event.data.href);
      if (nextAddress) setAddress(nextAddress);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const openAddress = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextUrl = fractalRouteUrl(address);
    if (!nextUrl) {
      setError(t("widgets.fractalSameSiteOnly"));
      return;
    }
    setError(null);
    setFrameUrl(nextUrl);
  };

  const syncAddress = () => {
    try {
      const currentUrl = frameRef.current?.contentWindow?.location.href;
      if (currentUrl) setAddress(currentUrl);
    } catch (loadError) {
      console.error("Could not read the GADTAC Fractal page address:", loadError);
    }
  };

  return (
    <>
      <FractalToolbar onSubmit={openAddress}>
        <FractalAddressInput
          type="text"
          value={address}
          aria-label={t("widgets.fractalAddress")}
          autoComplete="url"
          spellCheck={false}
          onChange={(event) => {
            setAddress(event.target.value);
            setError(null);
          }}
        />
        <ActionButton type="submit">{t("widgets.fractalGo")}</ActionButton>
      </FractalToolbar>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {frameUrl ? (
        <DetailFrame
          ref={frameRef}
          title={t("widgets.fractal")}
          src={frameUrl}
          onLoad={syncAddress}
        />
      ) : (
        <Content>
          <ErrorText role="alert">{t("widgets.invalidWidgetPage")}</ErrorText>
        </Content>
      )}
    </>
  );
}

function fractalRouteUrl(address: string) {
  try {
    const url = new URL(address, window.location.origin);
    if (url.origin !== window.location.origin || url.username || url.password) {
      return null;
    }
    url.searchParams.set("widget", "1");
    url.searchParams.set("fractal", "1");
    return url.toString();
  } catch {
    return null;
  }
}

function RandomNumberWidget() {
  const { t } = useLanguage();
  const [minimum, setMinimum] = useState("1");
  const [maximum, setMaximum] = useState("100");
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = () => {
    const min = Number(minimum);
    const max = Number(maximum);
    if (
      !minimum.trim() ||
      !maximum.trim() ||
      !Number.isSafeInteger(min) ||
      !Number.isSafeInteger(max)
    ) {
      setResult(null);
      setError(t("widgets.randomInvalidNumber"));
      return;
    }
    if (min > max) {
      setResult(null);
      setError(t("widgets.randomInvalidOrder"));
      return;
    }
    const range = max - min + 1;
    if (!Number.isSafeInteger(range)) {
      setResult(null);
      setError(t("widgets.randomRangeTooWide"));
      return;
    }
    setError(null);
    setResult(min + Math.floor(Math.random() * range));
  };

  return (
    <Content>
      <ContentHeading>{t("widgets.randomNumber")}</ContentHeading>
      <RandomRange>
        <RandomField>
          {t("widgets.randomMinimum")}
          <SearchInput
            type="number"
            step="1"
            value={minimum}
            onChange={(event) => {
              setMinimum(event.target.value);
              setResult(null);
              setError(null);
            }}
          />
        </RandomField>
        <RandomField>
          {t("widgets.randomMaximum")}
          <SearchInput
            type="number"
            step="1"
            value={maximum}
            onChange={(event) => {
              setMaximum(event.target.value);
              setResult(null);
              setError(null);
            }}
          />
        </RandomField>
      </RandomRange>
      <ActionButton type="button" onClick={generate}>
        {t("widgets.generateRandomNumber")}
      </ActionButton>
      <RandomResult aria-live="polite">{result ?? "—"}</RandomResult>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Content>
  );
}

type ProjectEntry = {
  id: string;
  title: string;
  kind: "notebook" | "localProblem";
};

function ProjectsWidget({
  onOpen,
}: {
  onOpen: (url: string, title: string) => void;
}) {
  const { t } = useLanguage();
  const [entries, setEntries] = useState<ProjectEntry[]>([]);
  const [organization, setOrganization] = useState<PortfolioOrganization>(
    () => emptyPortfolioOrganization()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const userId = auth.currentUser?.uid;

  useEffect(() => {
    let active = true;
    setOrganization(emptyPortfolioOrganization());
    setError(false);
    setLoading(true);
    const unsubscribeOrganization = userId
      ? onSnapshot(
          doc(db, "portfolioSettings", userId),
          (snapshot) => {
            if (active) {
              setOrganization(parsePortfolioOrganization(snapshot.data()));
            }
          },
          (loadError) => {
            console.error(
              "Could not load portfolio folders for the desktop widget:",
              loadError
            );
            if (active) setError(true);
          }
        )
      : undefined;
    const loadProjects = async () => {
      if (!userId) {
        setEntries([]);
        setLoading(false);
        return;
      }
      try {
        const notebooks = collection(db, "notebooks");
        const [owned, authored, shared, localProblems] = await Promise.all([
          getDocs(query(notebooks, where("owner", "==", userId))),
          getDocs(query(notebooks, where("authors", "array-contains", userId))),
          getDocs(query(notebooks, where("readers", "array-contains", userId))),
          getDocs(query(collection(db, "localProblems"), where("ownerId", "==", userId))),
        ]);
        if (!active) return;
        const notebookMap = new Map<string, ProjectEntry>();
        [...owned.docs, ...authored.docs, ...shared.docs].forEach((entry) => {
          const data = entry.data();
          notebookMap.set(entry.id, {
            id: entry.id,
            title: typeof data.title === "string" && data.title.trim() ? data.title : entry.id,
            kind: "notebook",
          });
        });
        const localEntries = localProblems.docs.map((entry) => {
          const data = entry.data();
          return {
            id: entry.id,
            title: typeof data.title === "string" && data.title.trim() ? data.title : entry.id,
            kind: "localProblem" as const,
          };
        });
        setEntries([...notebookMap.values(), ...localEntries].sort((a, b) => a.title.localeCompare(b.title)));
        setError(false);
      } catch (loadError) {
        console.error("Could not load projects for the desktop widget:", loadError);
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadProjects();
    return () => {
      active = false;
      unsubscribeOrganization?.();
    };
  }, [userId]);

  const openEntry = (entry: ProjectEntry) => {
    onOpen(
      entry.kind === "notebook"
        ? `/notes/${encodeURIComponent(entry.id)}`
        : `/notes?localProblem=${encodeURIComponent(entry.id)}`,
      entry.title
    );
  };
  const entriesInFolder = (folderId: string) =>
    entries.filter((entry) => (
      (organization.assignments[portfolioWorkKey(entry.kind, entry.id)] || "") ===
      folderId
    ));

  return (
    <Content>
      <ContentHeading>{t("widgets.myProjects")}</ContentHeading>
      {loading ? (
        <Muted>{t("widgets.loading")}</Muted>
      ) : error ? (
        <ErrorText role="alert">{t("widgets.loadError")}</ErrorText>
      ) : entries.length === 0 && organization.folders.length === 0 ? (
        <Muted>{t("widgets.noProjects")}</Muted>
      ) : (
        <EntryList>
          {organization.folders.map((folder) => {
            const folderEntries = entriesInFolder(folder.id);
            return (
              <div key={folder.id}>
                <ProjectFolderHeading>{`📁 ${folder.name}`}</ProjectFolderHeading>
                {folderEntries.length > 0 ? (
                  folderEntries.map((entry) => (
                    <EntryButton
                      key={`${entry.kind}-${entry.id}`}
                      onClick={() => openEntry(entry)}
                    >
                      <EntryName>{entry.title}</EntryName>
                      <EntryKind>
                        {entry.kind === "notebook"
                          ? t("widgets.notebook")
                          : t("widgets.localProblem")}
                      </EntryKind>
                    </EntryButton>
                  ))
                ) : (
                  <Muted>{t("portfolio.emptyFolder")}</Muted>
                )}
              </div>
            );
          })}
          <div>
            <ProjectFolderHeading>{`📁 ${t("portfolio.unfiled")}`}</ProjectFolderHeading>
            {entriesInFolder("").length > 0 ? (
              entriesInFolder("").map((entry) => (
                <EntryButton
                  key={`${entry.kind}-${entry.id}`}
                  onClick={() => openEntry(entry)}
                >
                  <EntryName>{entry.title}</EntryName>
                  <EntryKind>
                    {entry.kind === "notebook"
                      ? t("widgets.notebook")
                      : t("widgets.localProblem")}
                  </EntryKind>
                </EntryButton>
              ))
            ) : (
              <Muted>{t("portfolio.emptyFolder")}</Muted>
            )}
          </div>
        </EntryList>
      )}
    </Content>
  );
}

type ProblemEntry = { number: number; name: string };

function ProblemsWidget({
  onOpen,
}: {
  onOpen: (url: string, title: string) => void;
}) {
  const { t } = useLanguage();
  const [problems, setProblems] = useState<ProblemEntry[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    getDocs(query(collection(db, "problems"), orderBy("number", "desc"), limit(100)))
      .then((snapshot) => {
        if (!active) return;
        setProblems(
          snapshot.docs
            .map((entry) => ({
              number: Number(entry.data().number),
              name: typeof entry.data().name === "string" ? entry.data().name : entry.id,
            }))
            .filter((entry) => Number.isFinite(entry.number))
            .sort((a, b) => a.number - b.number)
        );
      })
      .catch((loadError) => {
        console.error("Could not load problems for the desktop widget:", loadError);
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = problems.filter((problem) =>
    `${problem.number} ${problem.name}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );

  return (
    <Content>
      <ContentHeading>{t("widgets.problem")}</ContentHeading>
      <ActionButton
        type="button"
        onClick={() => onOpen("/playground", t("widgets.problem"))}
      >
        {t("widgets.openProblemBrowser")}
      </ActionButton>
      <SearchInput
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("widgets.searchProblems")}
        aria-label={t("widgets.searchProblems")}
      />
      {loading ? (
        <Muted>{t("widgets.loading")}</Muted>
      ) : error ? (
        <ErrorText role="alert">{t("widgets.loadError")}</ErrorText>
      ) : filtered.length === 0 ? (
        <Muted>{t("widgets.noProblems")}</Muted>
      ) : (
        <EntryList>
          {filtered.map((problem) => (
            <EntryButton
              key={problem.number}
              onClick={() =>
                onOpen(`/problems/${problem.number}`, problem.name)
              }
            >
              <EntryName>{problem.name}</EntryName>
              <EntryKind>#{problem.number}</EntryKind>
            </EntryButton>
          ))}
        </EntryList>
      )}
    </Content>
  );
}

type Point = { x: number; y: number };
type BoardStroke = { points: Point[]; color: string };
type BoardLabelData = { id: string; text: string; latex: boolean; x: number; y: number };

function WhiteboardWidget() {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const currentStroke = useRef<Point[] | null>(null);
  const [strokes, setStrokes] = useState<BoardStroke[]>([]);
  const [labels, setLabels] = useState<BoardLabelData[]>([]);
  const [labelText, setLabelText] = useState("");
  const [labelType, setLabelType] = useState<"text" | "latex">("text");
  const [pendingLabel, setPendingLabel] = useState<{ text: string; latex: boolean } | null>(null);
  const [penColor, setPenColor] = useState("#17324d");

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return;
    context.scale(ratio, ratio);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 3;
    strokes.forEach((stroke) => {
      context.strokeStyle = stroke.color;
      stroke.points.forEach((point, index) => {
        const x = point.x * rect.width;
        const y = point.y * rect.height;
        if (index === 0) {
          context.beginPath();
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      });
      context.stroke();
    });
  }, [strokes]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(redraw);
    observer.observe(board);
    redraw();
    return () => observer.disconnect();
  }, [redraw]);

  const boardPoint = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const beginStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const point = boardPoint(event);
    if (pendingLabel) {
      setLabels((current) => [
        ...current,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ...pendingLabel,
          ...point,
        },
      ]);
      setPendingLabel(null);
      return;
    }
    currentStroke.current = [point];
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const drawStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const points = currentStroke.current;
    if (!points) return;
    const point = boardPoint(event);
    const previous = points[points.length - 1];
    points.push(point);
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext("2d");
    if (!context) return;
    context.strokeStyle = penColor;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(previous.x * rect.width, previous.y * rect.height);
    context.lineTo(point.x * rect.width, point.y * rect.height);
    context.stroke();
  };

  const finishStroke = () => {
    const points = currentStroke.current;
    if (!points) return;
    if (points.length === 1) {
      points.push(points[0]);
    }
    setStrokes((current) => [...current, { points, color: penColor }]);
    currentStroke.current = null;
  };

  const queueLabel = () => {
    if (!labelText.trim()) return;
    setPendingLabel({ text: labelText.trim(), latex: labelType === "latex" });
    setLabelText("");
  };

  return (
    <Content>
      <ContentHeading>{t("widgets.whiteboard")}</ContentHeading>
      <Muted>{pendingLabel ? t("widgets.placeLabel") : t("widgets.whiteboardHint")}</Muted>
      <BoardTools>
        <input
          aria-label={t("widgets.penColor")}
          type="color"
          value={penColor}
          onChange={(event) => setPenColor(event.target.value)}
        />
        <BoardSelect
          value={labelType}
          onChange={(event) =>
            setLabelType(event.target.value === "latex" ? "latex" : "text")
          }
          aria-label={t("widgets.labelType")}
        >
          <option value="text">{t("widgets.textLabel")}</option>
          <option value="latex">{t("widgets.latexLabel")}</option>
        </BoardSelect>
        <SearchInput
          value={labelText}
          onChange={(event) => setLabelText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              queueLabel();
            }
          }}
          placeholder={labelType === "latex" ? "x^2 + y^2 = z^2" : t("widgets.textLabel")}
          aria-label={t("widgets.textLabel")}
        />
        <ActionButton type="button" onClick={queueLabel} disabled={!labelText.trim()}>
          {t("widgets.addLabel")}
        </ActionButton>
        <ActionButton
          type="button"
          onClick={() => {
            setStrokes([]);
            setLabels([]);
            setPendingLabel(null);
          }}
        >
          {t("widgets.clearBoard")}
        </ActionButton>
      </BoardTools>
      <BoardArea ref={boardRef}>
        <BoardCanvas
          ref={canvasRef}
          onPointerDown={beginStroke}
          onPointerMove={drawStroke}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {labels.map((label) => (
          <BoardLabel key={label.id} $x={label.x} $y={label.y}>
            {label.latex ? (
              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {`$${label.text}$`}
              </ReactMarkdown>
            ) : (
              label.text
            )}
          </BoardLabel>
        ))}
      </BoardArea>
    </Content>
  );
}
