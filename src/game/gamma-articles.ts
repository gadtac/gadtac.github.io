import { parseAttachments } from "./attachments";

export type ForumArticle = {
  id: string;
  title: string;
  content: string;
  authorUID: string;
  authorNickname: string;
  timestamp: string;
  articleNumber: number;
  views: number;
  commentCount: number;
  upvoteCount: number;
  downvoteCount: number;
  notice: boolean;
  attachments: ReturnType<typeof parseAttachments>;
};

export function articleFromData(id: string, data: Record<string, unknown>): ForumArticle {
  return {
    id,
    title: typeof data.title === "string" ? data.title : "Untitled",
    content: typeof data.content === "string" ? data.content : "",
    authorUID: typeof data.authorUID === "string" ? data.authorUID : "",
    authorNickname: typeof data.authorNickname === "string" ? data.authorNickname : "user",
    timestamp: typeof data.timestamp === "string" ? data.timestamp : "",
    articleNumber: typeof data.articleNumber === "number" ? data.articleNumber : 0,
    views: typeof data.views === "number" ? data.views : 0,
    commentCount: typeof data.commentCount === "number" ? data.commentCount : 0,
    upvoteCount: typeof data.upvoteCount === "number" ? data.upvoteCount : 0,
    downvoteCount: typeof data.downvoteCount === "number" ? data.downvoteCount : 0,
    notice: data.notice === true,
    attachments: parseAttachments(data.attachments),
  };
}
