import styled from "styled-components";
import type { CollabPeer } from "../game/document-collab";
import { useLanguage } from "../language";

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  max-width: 280px;
`;

const Chip = styled.span<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 120px;
  padding: 2px 8px 2px 6px;
  border-radius: 999px;
  border: 1px solid ${(props) => props.$color};
  color: #f8fafc;
  background: rgba(15, 23, 42, 0.55);
  font-size: 12px;
  line-height: 1.4;
`;

const Dot = styled.span<{ $color: string }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${(props) => props.$color};
  flex-shrink: 0;
`;

const Name = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export default function CollabPresence({ peers }: { peers: CollabPeer[] }) {
  const { t } = useLanguage();
  if (peers.length === 0) return null;
  return (
    <Row aria-label={t("notes.collabHere")}>
      {peers.map((peer) => (
        <Chip key={peer.uid} $color={peer.color} title={`${peer.name} · ${t("notes.collabHere")}`}>
          <Dot $color={peer.color} />
          <Name>{peer.name}</Name>
        </Chip>
      ))}
    </Row>
  );
}
