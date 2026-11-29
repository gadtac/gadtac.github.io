import styled from "styled-components";
import type { GammaPerson, GammaRole } from "../game/gammas";
import { RatedNickname } from "./rated-nickname";

const Tag = styled.span<{ $role: GammaRole }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  padding: 0 7px;
  height: 18px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  line-height: 18px;
  letter-spacing: 0.02em;
  color: ${({ $role }) => ($role === "owner" ? "#3a2200" : "#06243a")};
  background: ${({ $role }) => ($role === "owner" ? "#f39c12" : "#3498db")};
`;

export function RoleTag({ role }: { role?: GammaRole | null }) {
  if (role !== "owner" && role !== "manager") return null;
  return <Tag $role={role}>{role === "owner" ? "Owner" : "Manager"}</Tag>;
}

export function NameWithRole({
  uid,
  name,
  people,
}: {
  uid?: string;
  name: string;
  people: Record<string, GammaPerson>;
}) {
  const person = uid ? people[uid] : undefined;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, lineHeight: "18px" }}>
      <RatedNickname uid={uid} name={name} />
      <RoleTag role={person?.banned ? null : person?.role} />
    </span>
  );
}
