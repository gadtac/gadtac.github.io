import { useState } from "react";
import styled from "styled-components";
import { useLanguage } from "../language";

const Card = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
  padding: 8px 10px;
  border: 1px solid #314152;
  border-left: 3px solid #38bdf8;
  border-radius: 8px;
  background: #141a21;
  color: #f2f6fa;
`;

const Name = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  font-weight: 800;
`;

const FileName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Action = styled.button`
  flex: none;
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
  width: min(720px, 100%);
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

const Scroll = styled.pre`
  min-height: 0;
  max-height: 320px;
  margin: 0;
  overflow: auto;
  padding: 12px;
  border: 1px solid #243140;
  border-radius: 8px;
  background: #0d1218;
  color: #e8edf2;
  font: 14px/1.5 ui-monospace, "Courier New", monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function TextFileWidget({ name, text }: { name: string; text: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <Name>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3a1 1 0 0 1 1 1v8.17l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L11 12.17V4a1 1 0 0 1 1-1z"
          />
          <path fill="currentColor" d="M5 19a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1z" />
        </svg>
        <FileName>{name}</FileName>
      </Name>
      <Action type="button" onClick={() => setOpen(true)}>
        {t("widget.preview")}
      </Action>
      <Action type="button" onClick={() => downloadText(name, text)}>
        {t("widget.download")}
      </Action>
      {open ? (
        <Backdrop onMouseDown={() => setOpen(false)}>
          <Panel
            role="dialog"
            aria-modal="true"
            aria-label={name}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <PanelBar>
              <FileName>{name}</FileName>
              <Action type="button" onClick={() => setOpen(false)}>
                {t("widget.close")}
              </Action>
            </PanelBar>
            <Scroll>{text}</Scroll>
          </Panel>
        </Backdrop>
      ) : null}
    </Card>
  );
}
