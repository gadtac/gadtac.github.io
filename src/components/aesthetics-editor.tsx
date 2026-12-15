import { useEffect, useState } from "react";
import styled from "styled-components";
import { useLanguage, type TranslationKey } from "../language";
import {
  AESTHETIC_COLOR_SEED,
  AESTHETIC_COLOR_SLOTS,
  AESTHETIC_SLOTS,
  isSafeColor,
  isSafeGradient,
  paintOf,
  readAestheticImage,
  readAesthetics,
  subscribeAesthetics,
  writeAesthetics,
  type AestheticMode,
  type AestheticSlotId,
  type AestheticTheme,
} from "../game/aesthetics";

const Stack = styled.div`
  display: grid;
  gap: 16px;
`;

const Slot = styled.section`
  display: grid;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
`;

const Name = styled.h3`
  margin: 0;
  font-size: 15px;
  font-weight: 800;
`;

const Help = styled.p`
  margin: 0;
  color: #9aa4af;
  font-size: 13px;
  line-height: 1.45;
`;

const Swatch = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 56px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-size: 18px;
  font-weight: 800;
`;

const Modes = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const ModeButton = styled.button<{ $on?: boolean }>`
  border: 1px solid ${(props) => (props.$on ? "var(--gadtac-accent, #1d9bf0)" : "#2f4361")};
  background: ${(props) => (props.$on ? "rgba(29, 155, 240, 0.16)" : "transparent")};
  color: #fff;
  border-radius: 999px;
  padding: 6px 12px;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const ColorRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

const ColorInput = styled.input`
  width: 48px;
  height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
`;

const TextInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid #2f4361;
  font-size: 14px;
  color: #f7f9fc;
  background: rgba(255, 255, 255, 0.05);
`;

const GradientInput = styled.textarea`
  width: 100%;
  min-height: 72px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid #2f4361;
  font-size: 13px;
  color: #f7f9fc;
  background: rgba(255, 255, 255, 0.05);
  resize: vertical;
`;

const ErrorText = styled.p`
  margin: 0;
  color: #ff8a8a;
  font-size: 13px;
`;

const FileButton = styled.label`
  width: fit-content;
  border-radius: 999px;
  padding: 8px 12px;
  background: #243044;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const SLOT_ROLE: Record<AestheticSlotId, TranslationKey> = {
  dawn: "aesthetics.role.dawn",
  chalkboard: "aesthetics.role.chalkboard",
  manuscript: "aesthetics.role.manuscript",
  topbar: "aesthetics.role.topbar",
  accent: "aesthetics.role.accent",
  text: "aesthetics.role.text",
  muted: "aesthetics.role.muted",
  link: "aesthetics.role.link",
};

const SLOT_PRESET_NAME: Partial<Record<AestheticSlotId, TranslationKey>> = {
  dawn: "aesthetics.dawn",
  chalkboard: "aesthetics.chalkboard",
  manuscript: "aesthetics.name.manuscript",
  topbar: "aesthetics.name.topbar",
  accent: "aesthetics.name.accent",
};

const MODES: AestheticMode[] = ["preset", "color", "gradient", "image"];

function hexForPicker(value: string, fallback: string) {
  const full = value.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (full) return `#${full[1]}`;
  const short = value.trim().match(/^#([0-9a-fA-F]{3})$/);
  if (!short) return fallback;
  const [red, green, blue] = short[1].split("");
  return `#${red}${red}${green}${green}${blue}${blue}`;
}

export function AestheticsEditor({ themeId }: { themeId?: string } = {}) {
  const { t } = useLanguage();
  const [theme, setTheme] = useState<AestheticTheme>(() => readAesthetics());
  const [drafts, setDrafts] = useState<Partial<Record<AestheticSlotId, string>>>({});
  const [error, setError] = useState("");

  useEffect(() => subscribeAesthetics(() => setTheme(readAesthetics())), []);

  const activeSlots = themeId
    ? theme.themes.find((item) => item.id === themeId)?.slots ?? {}
    : theme.slots;

  const withSlots = (slots: AestheticTheme["slots"]) => (
    themeId
      ? {
          ...theme,
          themes: theme.themes.map((entry) => entry.id === themeId ? { ...entry, slots } : entry),
        }
      : { ...theme, slots }
  );

  const commitSlots = (slots: AestheticTheme["slots"]) => {
    const next = withSlots(slots);
    try {
      writeAesthetics(themeId ? { themes: next.themes } : { slots });
      setTheme(next);
      setError("");
    } catch (saveError) {
      console.error(saveError);
      setError(t("aesthetics.storageError"));
    }
  };

  const setSlot = (id: AestheticSlotId, mode: AestheticMode, value: string) => {
    commitSlots({ ...activeSlots, [id]: { mode, value } });
  };

  return (
    <Stack>
      {AESTHETIC_SLOTS.map((id) => {
        const slot = activeSlots[id];
        const mode = slot?.mode || "preset";
        const colorOnly = AESTHETIC_COLOR_SLOTS.has(id);
        const modes = colorOnly ? MODES.filter((item) => item !== "gradient" && item !== "image") : MODES;
        const draft = drafts[id] ?? (mode === "gradient" ? slot?.value || "" : "");
        const presetName = SLOT_PRESET_NAME[id];
        const paint = paintOf(id, { ...theme, slots: activeSlots });
        return (
          <Slot key={id}>
            <Name>{t(SLOT_ROLE[id])}</Name>
            {mode === "preset" && presetName ? <Help>{t(presetName)}</Help> : null}
            <Swatch
              style={
                colorOnly
                  ? { background: "#12161c", color: paint }
                  : { background: paint }
              }
            >
              {colorOnly ? "가 Aa" : null}
            </Swatch>
            <Modes>
              {modes.map((item) => (
                <ModeButton
                  key={item}
                  type="button"
                  $on={mode === item}
                  onClick={() => {
                    if (item === "preset") setSlot(id, "preset", "");
                    else if (item === "color") setSlot(id, "color", hexForPicker(slot?.value || "", AESTHETIC_COLOR_SEED[id]));
                    else if (item === "gradient") {
                      setDrafts((current) => ({ ...current, [id]: slot?.mode === "gradient" ? slot.value : "" }));
                      setSlot(id, "gradient", slot?.mode === "gradient" ? slot.value : "");
                    } else {
                      setSlot(id, "image", slot?.mode === "image" ? slot.value : "");
                    }
                  }}
                >
                  {t(`aesthetics.${item}` as TranslationKey)}
                </ModeButton>
              ))}
            </Modes>
            {mode === "color" ? (
              <ColorRow>
                <ColorInput
                  type="color"
                  aria-label={t(SLOT_ROLE[id])}
                  value={hexForPicker(slot?.value || "", AESTHETIC_COLOR_SEED[id])}
                  onChange={(event) => setSlot(id, "color", event.target.value)}
                />
                <TextInput
                  value={slot?.value || ""}
                  spellCheck={false}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isSafeColor(next)) setSlot(id, "color", next.trim());
                    else setTheme(withSlots({ ...activeSlots, [id]: { mode: "color", value: next } }));
                  }}
                />
              </ColorRow>
            ) : null}
            {mode === "gradient" ? (
              <GradientInput
                value={draft}
                spellCheck={false}
                placeholder="linear-gradient(180deg, #060b17, #09121f)"
                onChange={(event) => {
                  const next = event.target.value;
                  setDrafts((current) => ({ ...current, [id]: next }));
                  if (isSafeGradient(next)) setSlot(id, "gradient", next.trim());
                }}
              />
            ) : null}
            {mode === "image" ? (
              <ColorRow>
                <FileButton>
                  {t("aesthetics.upload")}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      void readAestheticImage(file)
                        .then((url) => setSlot(id, "image", url))
                        .catch((readError: unknown) => {
                          console.error(readError);
                          const reason = readError instanceof Error ? readError.message : "";
                          setError(reason === "large" ? t("aesthetics.imageTooLarge") : t("aesthetics.imageFailed"));
                        });
                    }}
                  />
                </FileButton>
              </ColorRow>
            ) : null}
            {mode === "gradient" && draft.trim() && !isSafeGradient(draft) ? (
              <ErrorText>{t("aesthetics.gradientInvalid")}</ErrorText>
            ) : null}
          </Slot>
        );
      })}
      <Slot>
        <Name>{t("aesthetics.loadingMessage")}</Name>
        <TextInput
          value={theme.messages.loading}
          aria-label={t("aesthetics.loadingMessage")}
          onChange={(event) => {
            const messages = { loading: event.target.value };
            setTheme({ ...theme, messages });
            try {
              writeAesthetics({ messages });
            } catch (saveError) {
              console.error(saveError);
              setError(t("aesthetics.storageError"));
            }
          }}
        />
      </Slot>
      <ModeButton
        type="button"
        onClick={() => commitSlots({})}
      >
        {t("aesthetics.resetAll")}
      </ModeButton>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Stack>
  );
}
