import { useEffect } from "react";
import styled from "styled-components";
import { PEARL_COLORS } from "./editor-settings-modal";

export type PearlMenuEntry = {
  key: string;
  field: "main" | "extra";
  fieldLabel: string;
  id: number;
  index: number;
  length: number;
  snippet: string;
};

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 3200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.7);
`;

const Panel = styled.div`
  display: grid;
  gap: 12px;
  width: min(720px, 100%);
  max-height: min(72vh, 640px);
  padding: 20px;
  overflow: hidden;
  background: #0d0d0d;
  border: 1px solid #2c5282;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
`;

const Title = styled.h2`
  margin: 0;
  color: white;
  font-size: 18px;
  text-align: center;
`;

const Hint = styled.p`
  margin: 0;
  color: #9eacba;
  font-size: 13px;
  line-height: 1.45;
`;

const List = styled.div`
  display: grid;
  gap: 8px;
  min-height: 0;
  overflow-y: auto;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  background: #151b22;
  border: 1px solid #2d3a48;
  border-radius: 8px;
`;

const Star = styled.span<{ $color: string }>`
  color: ${({ $color }) => $color};
  font-size: 22px;
  line-height: 1;
  text-shadow: 0 0 8px currentColor;
`;

const Meta = styled.div`
  min-width: 0;
`;

const FieldName = styled.div`
  color: #7ec8ff;
  font-size: 12px;
  font-weight: 700;
`;

const Snippet = styled.div`
  color: #dce8f3;
  font-size: 13px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const Actions = styled.div`
  display: flex;
  gap: 6px;
`;

const Button = styled.button<{ $danger?: boolean }>`
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: ${({ $danger }) => ($danger ? "#7a2020" : "#2c5282")};
  color: white;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background: ${({ $danger }) => ($danger ? "#9b2c2c" : "#1d3f66")};
  }
`;

const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
`;

const Empty = styled.div`
  padding: 24px 8px;
  color: #8d9aa8;
  font-size: 13px;
  text-align: center;
`;

export default function PearlMenuModal({
  open,
  entries,
  onJump,
  onDelete,
  onDeleteAll,
  onClose,
  readOnly = false,
}: {
  open: boolean;
  entries: PearlMenuEntry[];
  onJump: (entry: PearlMenuEntry) => void;
  onDelete: (entry: PearlMenuEntry) => void;
  onDeleteAll: () => void;
  onClose: () => void;
  readOnly?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <Overlay
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <Panel role="dialog" aria-label="Pearl menu">
        <Title>Pearl menu</Title>
        <Hint>Jump to a pearl or delete it. Add pearl always creates a new one.</Hint>
        <List>
          {entries.length === 0 ? (
            <Empty>No pearls in this document.</Empty>
          ) : (
            entries.map((entry) => (
              <Row key={entry.key}>
                <Star $color={PEARL_COLORS[entry.id % PEARL_COLORS.length]}>*</Star>
                <Meta>
                  <FieldName>{entry.fieldLabel}</FieldName>
                  <Snippet title={entry.snippet}>{entry.snippet}</Snippet>
                </Meta>
                <Actions>
                  <Button type="button" onClick={() => onJump(entry)}>
                    Jump
                  </Button>
                  {!readOnly && (
                    <Button type="button" $danger onClick={() => onDelete(entry)}>
                      Delete
                    </Button>
                  )}
                </Actions>
              </Row>
            ))
          )}
        </List>
        <Footer>
          {entries.length > 0 && !readOnly && (
            <Button type="button" $danger onClick={onDeleteAll}>
              Delete all
            </Button>
          )}
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        </Footer>
      </Panel>
    </Overlay>
  );
}
