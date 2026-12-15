import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { useLanguage } from "../language";
import { AestheticsEditor } from "./aesthetics-editor";
import {
  newAestheticId,
  observedAddress,
  readAesthetics,
  resolveObservedAddress,
  writeAesthetics,
  type AestheticRule,
  type AestheticTheme,
  type NamedAesthetic,
} from "../game/aesthetics";

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 12000;
  background: rgba(0, 0, 0, 0.72);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 24px 16px;
`;

const Dialog = styled.div`
  width: min(760px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  display: grid;
  gap: 16px;
  padding: 22px;
  border-radius: 18px;
  background: #12161c;
  border: 1px solid #303943;
  color: #e8edf2;
`;

const Head = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 18px;
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

const Field = styled.input`
  min-width: 0;
  flex: 1 1 140px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid #2f4361;
  background: rgba(255, 255, 255, 0.05);
  color: #f7f9fc;
  font: inherit;
  font-size: 14px;
`;

const Button = styled.button`
  border: 0;
  border-radius: 999px;
  padding: 8px 12px;
  background: #243044;
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
`;

const Card = styled.section`
  display: grid;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
`;

const Help = styled.p`
  margin: 0;
  color: var(--gadtac-muted, #9aa4af);
  font-size: 13px;
  line-height: 1.45;
`;

function moveItem<T>(items: T[], index: number, direction: -1 | 1) {
  const next = index + direction;
  if (next < 0 || next >= items.length) return items;
  const copy = items.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

export function AestheticsAdvanced({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const [theme, setTheme] = useState<AestheticTheme>(() => readAesthetics());
  const [themeId, setThemeId] = useState(theme.themes[0]?.id || "");
  const [ip, setIp] = useState(observedAddress);
  const [editingThemeId, setEditingThemeId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setIp(observedAddress()), 2000);
    return () => window.clearInterval(timer);
  }, []);

  const save = (next: Pick<AestheticTheme, "themes" | "rules">) => {
    try {
      const latest = readAesthetics();
      const stored = writeAesthetics({
        slots: latest.slots,
        messages: latest.messages,
        themes: next.themes,
        rules: next.rules,
      });
      setTheme(stored);
    } catch (error) {
      console.error(error);
    }
  };

  const selected = theme.themes.find((item) => item.id === themeId) || theme.themes[0] || null;

  const addTheme = () => {
    const created: NamedAesthetic = {
      id: newAestheticId(),
      name: `My Theme ${theme.themes.length + 1}`,
      slots: { ...readAesthetics().slots },
    };
    setThemeId(created.id);
    save({ themes: [...theme.themes, created], rules: theme.rules });
  };

  const addRule = () => {
    let themes = theme.themes;
    let host = selected || themes[0];
    if (!host) {
      host = {
        id: newAestheticId(),
        name: "My Theme 1",
        slots: { ...readAesthetics().slots },
      };
      themes = [host];
      setThemeId(host.id);
    }
    const rule: AestheticRule = {
      id: newAestheticId(),
      name: "",
      themeId: host.id,
      pairs: [],
    };
    save({ themes, rules: [...theme.rules, rule] });
  };

  const dialog = (
    <Overlay onClick={onClose}>
      <Dialog onClick={(event) => event.stopPropagation()} role="dialog" aria-label={t("settings.advanced")}>
        <Head>
          <Title>{t("settings.advanced")}</Title>
          <Button type="button" onClick={onClose}>{t("widget.close")}</Button>
        </Head>
        <Help>{ip ? t("aesthetics.currentIp", { ip }) : t("aesthetics.ipPending")}</Help>
        <Help>{t("aesthetics.ipPrivate")}</Help>
        <Help>{t("aesthetics.conditionHelp")}</Help>
        <Help>{t("aesthetics.fallback")}</Help>

        <Card>
          <Row>
            <strong>{t("aesthetics.themes")}</strong>
            <Button type="button" onClick={addTheme}>{t("aesthetics.newTheme")}</Button>
          </Row>
          {theme.themes.map((item) => (
            <div key={item.id} style={{ display: "grid", gap: 8 }}>
            <Row>
              <Field
                value={item.name}
                aria-label={t("aesthetics.themes")}
                onChange={(event) => {
                  const name = event.target.value;
                  save({
                    ...theme,
                    themes: theme.themes.map((entry) => entry.id === item.id ? { ...entry, name } : entry),
                  });
                }}
              />
              <Button type="button" onClick={() => setThemeId(item.id)}>
                {themeId === item.id ? t("aesthetics.selected") : t("aesthetics.select")}
              </Button>
              <Button
                type="button"
                onClick={() => setEditingThemeId((current) => current === item.id ? null : item.id)}
              >
                {t("aesthetics.editTheme")}
              </Button>
              <Button
                type="button"
                onClick={() => save({
                  ...theme,
                  themes: theme.themes.map((entry) => (
                    entry.id === item.id ? { ...entry, slots: { ...readAesthetics().slots } } : entry
                  )),
                })}
              >
                {t("aesthetics.saveTheme")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const themes = theme.themes.filter((entry) => entry.id !== item.id);
                  if (themeId === item.id) setThemeId(themes[0]?.id || "");
                  if (editingThemeId === item.id) setEditingThemeId(null);
                  save({
                    ...theme,
                    themes,
                    rules: theme.rules.filter((rule) => rule.themeId !== item.id),
                  });
                }}
              >
                {t("aesthetics.delete")}
              </Button>
            </Row>
            {editingThemeId === item.id ? <AestheticsEditor themeId={item.id} /> : null}
            </div>
          ))}
        </Card>

        <Row>
          {selected ? <strong>{selected.name}</strong> : <strong>{t("aesthetics.defaultTheme")}</strong>}
          <Button type="button" onClick={addRule}>{t("aesthetics.newCondition")}</Button>
        </Row>

        {theme.rules.map((rule, index) => (
          <Card key={rule.id}>
            <Row>
              <Field
                value={theme.themes.find((item) => item.id === rule.themeId)?.name || ""}
                aria-label={t("aesthetics.themes")}
                onChange={(event) => {
                  const name = event.target.value;
                  const themes = theme.themes.some((item) => item.id === rule.themeId)
                    ? theme.themes.map((item) => item.id === rule.themeId ? { ...item, name } : item)
                    : theme.themes;
                  save({ ...theme, themes });
                }}
              />
              <Field
                value={rule.name}
                placeholder={t("aesthetics.conditionName")}
                aria-label={t("aesthetics.conditionName")}
                onChange={(event) => {
                  const name = event.target.value;
                  save({
                    ...theme,
                    rules: theme.rules.map((entry) => entry.id === rule.id ? { ...entry, name } : entry),
                  });
                }}
              />
              <Button type="button" onClick={() => save({ ...theme, rules: moveItem(theme.rules, index, -1) })}>
                {t("aesthetics.moveUp")}
              </Button>
              <Button type="button" onClick={() => save({ ...theme, rules: moveItem(theme.rules, index, 1) })}>
                {t("aesthetics.moveDown")}
              </Button>
              <Button
                type="button"
                onClick={() => save({ ...theme, rules: theme.rules.filter((entry) => entry.id !== rule.id) })}
              >
                {t("aesthetics.delete")}
              </Button>
            </Row>
            {rule.name ? <strong>{rule.name}</strong> : null}
            {rule.pairs.map((pair) => (
              <Row key={pair.id}>
                <span>IP</span>
                <Field
                  value={pair.ip}
                  placeholder={t("aesthetics.any")}
                  aria-label="IP"
                  onChange={(event) => {
                    const ipValue = event.target.value;
                    save({
                      ...theme,
                      rules: theme.rules.map((entry) => entry.id === rule.id
                        ? { ...entry, pairs: entry.pairs.map((item) => item.id === pair.id ? { ...item, ip: ipValue } : item) }
                        : entry),
                    });
                  }}
                />
                <Button
                  type="button"
                  onClick={() => {
                    const snapshot = theme;
                    void resolveObservedAddress().then((address) => {
                      if (!address) return;
                      setIp(address);
                      save({
                        ...snapshot,
                        rules: snapshot.rules.map((entry) => entry.id === rule.id
                          ? { ...entry, pairs: entry.pairs.map((item) => item.id === pair.id ? { ...item, ip: address } : item) }
                          : entry),
                      });
                    });
                  }}
                >
                  {t("aesthetics.useCurrentIp")}
                </Button>
                <span>{t("aesthetics.time")}</span>
                <Field
                  value={pair.time}
                  placeholder={t("aesthetics.any")}
                  aria-label={t("aesthetics.time")}
                  onChange={(event) => {
                    const time = event.target.value;
                    save({
                      ...theme,
                      rules: theme.rules.map((entry) => entry.id === rule.id
                        ? { ...entry, pairs: entry.pairs.map((item) => item.id === pair.id ? { ...item, time } : item) }
                        : entry),
                    });
                  }}
                />
                <Button
                  type="button"
                  onClick={() => save({
                    ...theme,
                    rules: theme.rules.map((entry) => entry.id === rule.id
                      ? { ...entry, pairs: entry.pairs.filter((item) => item.id !== pair.id) }
                      : entry),
                  })}
                >
                  {t("aesthetics.delete")}
                </Button>
              </Row>
            ))}
            <Button
              type="button"
              onClick={() => save({
                ...theme,
                rules: theme.rules.map((entry) => entry.id === rule.id
                  ? { ...entry, pairs: [...entry.pairs, { id: newAestheticId(), ip: "", time: "" }] }
                  : entry),
              })}
            >
              {t("aesthetics.addPair")}
            </Button>
          </Card>
        ))}
      </Dialog>
    </Overlay>
  );

  return createPortal(dialog, document.body);
}
