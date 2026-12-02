import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ReadingFont = "system" | "academic" | "classic";

type ReadingFontContextValue = {
  font: ReadingFont;
  setFont: (font: ReadingFont) => void;
  storageError: boolean;
};

const STORAGE_KEY = "gadtac.reading-font.v1";
const ReadingFontContext = createContext<ReadingFontContextValue | null>(null);

function isReadingFont(value: string | null): value is ReadingFont {
  return value === "system" || value === "academic" || value === "classic";
}

function readStoredFont() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return {
      font: isReadingFont(stored) ? stored : "system" as const,
      storageError: false,
    };
  } catch (error) {
    console.error("Could not load the reading font preference:", error);
    return { font: "system" as const, storageError: true };
  }
}

export function ReadingFontProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(readStoredFont);
  const [font, setFontState] = useState<ReadingFont>(initial.font);
  const [storageError, setStorageError] = useState(initial.storageError);

  useLayoutEffect(() => {
    document.documentElement.dataset.readingFont = font;
  }, [font]);

  const setFont = useCallback((nextFont: ReadingFont) => {
    setFontState(nextFont);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextFont);
      setStorageError(false);
    } catch (error) {
      console.error("Could not save the reading font preference:", error);
      setStorageError(true);
    }
  }, []);

  const value = useMemo(
    () => ({ font, setFont, storageError }),
    [font, setFont, storageError]
  );

  return (
    <ReadingFontContext.Provider value={value}>
      {children}
    </ReadingFontContext.Provider>
  );
}

export function useReadingFont() {
  const context = useContext(ReadingFontContext);
  if (!context) {
    throw new Error("useReadingFont must be used within ReadingFontProvider.");
  }
  return context;
}
