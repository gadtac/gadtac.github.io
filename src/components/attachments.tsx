import styled from "styled-components";
import {
  formatFileSize,
  isImageAttachment,
  type Attachment,
} from "../game/attachments";

const Gallery = styled.div`
  display: grid;
  gap: 10px;
`;

const Image = styled.img`
  display: block;
  max-width: min(100%, 520px);
  max-height: 360px;
  border-radius: 12px;
  border: 1px solid #2e2e2e;
  object-fit: contain;
  background: #0c0c0c;
`;

const FileRow = styled.a`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background: #141414;
  border: 1px solid #2a2a2a;
  border-radius: 10px;
  color: #d7dce1;
  text-decoration: none;

  &:hover {
    border-color: #1d9bf0;
  }
`;

export function AttachmentList({ attachments }: { attachments?: Attachment[] | null }) {
  if (!attachments || attachments.length === 0) return null;
  return (
    <Gallery>
      {attachments.map((attachment) =>
        isImageAttachment(attachment) ? (
          <a key={attachment.path} href={attachment.url} target="_blank" rel="noreferrer">
            <Image src={attachment.url} alt={attachment.name} />
          </a>
        ) : (
          <FileRow key={attachment.path} href={attachment.url} target="_blank" rel="noreferrer">
            <span>
              {attachment.name} · {formatFileSize(attachment.size)}
            </span>
            <span>Download</span>
          </FileRow>
        )
      )}
    </Gallery>
  );
}
