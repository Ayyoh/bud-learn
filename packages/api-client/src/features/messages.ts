import {
  type ChatTarget,
  directChatListSchema,
  directChatSchema,
  directMessageListSchema,
  foundMessageListSchema,
  type PlanSession,
  type ReactionFace,
  type SendDirectMessage,
  type SendPicture,
} from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

/** Which messages of a chat to load, by their positions: those before or after one, or those on both sides of it. */
export type ChatSpan = { before: number } | { after: number } | { around: number };

/** The messages with a friend, or those of a group. */
const at = (chat: ChatTarget) =>
  "groupId" in chat
    ? { messages: `/api/groups/${chat.groupId}/messages`, base: `/api/groups/${chat.groupId}` }
    : { messages: `/api/messages/${encodeURIComponent(chat.username)}`, base: `/api/messages/${encodeURIComponent(chat.username)}` };

/** Messages between friends and in groups. For those with the tutor, see tutor.ts. */
export const messages = ({ baseUrl, request }: Http) => ({
  listDirectChats: (signal?: AbortSignal) => request("/api/messages", directChatListSchema, { signal }),
  /** The latest messages of a chat, or others. */
  getDirectChat: (chat: ChatTarget, span: ChatSpan | null = null, signal?: AbortSignal) =>
    request(`${at(chat).messages}${span ? `?${new URLSearchParams(Object.entries(span).map(([side, position]) => [side, String(position)])).toString()}` : ""}`, directChatSchema, { signal }),
  /** Messages of a chat with these words in them, newest first. */
  searchDirectChat: (chat: ChatTarget, words: string, signal?: AbortSignal) =>
    request(`${at(chat).base}/search?q=${encodeURIComponent(words)}`, foundMessageListSchema, { signal }),
  sendDirectMessage: (chat: ChatTarget, message: SendDirectMessage) => request(at(chat).messages, noContent, { method: "POST", body: message }),
  /** The picture is made smaller, and what the file says about where it was taken is left out. */
  sendPicture: (chat: ChatTarget, file: File, message: SendPicture) => {
    const body = new FormData();
    body.append("file", file);
    body.append("message", JSON.stringify(message));
    return request(`${"groupId" in chat ? at(chat).base : at(chat).messages}/pictures`, noContent, { method: "POST", body });
  },
  /** Opening it needs someone to be signed in who can see the message. */
  messagePictureUrl: (id: string) => `${baseUrl}/api/sent-messages/${id}/picture`,
  /** Whether new messages stay quiet. They still arrive. */
  muteChat: (chat: ChatTarget, muted: boolean) => request(`${at(chat).base}/mute`, noContent, { method: "PUT", body: { muted } }),
  readDirectChat: (chat: ChatTarget) => request(`${at(chat).base}/read`, noContent, { method: "POST" }),
  /** Tells the others that the student is typing. It shows for a few seconds. */
  sayTyping: (chat: ChatTarget) => request(`${at(chat).base}/typing`, noContent, { method: "POST" }),
  /** Changes what the student wrote. Only works for a while after sending it. */
  editDirectMessage: (id: string, text: string) => request(`/api/sent-messages/${id}`, noContent, { method: "PUT", body: { text } }),
  /** Keeps a message in view for everyone in the chat, or stops that. */
  pinMessage: (id: string, pinned: boolean) => request(`/api/sent-messages/${id}/pin`, noContent, { method: "PUT", body: { pinned } }),
  /** Suggests a time to study together to a group. */
  planSession: (groupId: string, session: PlanSession) => request(`/api/groups/${groupId}/sessions`, noContent, { method: "POST", body: session }),
  /** Says whether the student comes to a study session, which puts a reminder in their planner. */
  joinSession: (id: string, coming: boolean, timeZone: string) =>
    request(`/api/sent-messages/${id}/coming`, noContent, { method: "PUT", body: { coming, timeZone } }),
  /** Takes back a message of the student's own, for everyone. */
  deleteDirectMessage: (id: string) => request(`/api/sent-messages/${id}`, noContent, { method: "DELETE" }),
  /** Puts a face on a message, or takes the student's off it. */
  reactTo: (id: string, face: ReactionFace | null) => request(`/api/sent-messages/${id}/reaction`, noContent, { method: "PUT", body: { face } }),
  /** The quizzes and decks that were sent to a group. */
  listGroupSets: (groupId: string, signal?: AbortSignal) => request(`/api/groups/${groupId}/sets`, directMessageListSchema, { signal }),
});
