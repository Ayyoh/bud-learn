import {
  type ChatTarget,
  directChatListSchema,
  directChatSchema,
  directMessageListSchema,
  type ReactionFace,
  type SendDirectMessage,
} from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

/** The messages with a friend, or those of a group. */
const at = (chat: ChatTarget) =>
  "groupId" in chat
    ? { messages: `/api/groups/${chat.groupId}/messages`, base: `/api/groups/${chat.groupId}` }
    : { messages: `/api/messages/${encodeURIComponent(chat.username)}`, base: `/api/messages/${encodeURIComponent(chat.username)}` };

/** Messages between friends and in groups. For those with the tutor, see tutor.ts. */
export const messages = ({ request }: Http) => ({
  listDirectChats: (signal?: AbortSignal) => request("/api/messages", directChatListSchema, { signal }),
  /** The latest messages of a chat, or those before `earlier`. */
  getDirectChat: (chat: ChatTarget, earlier: number | null = null, signal?: AbortSignal) =>
    request(`${at(chat).messages}${earlier === null ? "" : `?before=${earlier}`}`, directChatSchema, { signal }),
  sendDirectMessage: (chat: ChatTarget, message: SendDirectMessage) => request(at(chat).messages, noContent, { method: "POST", body: message }),
  readDirectChat: (chat: ChatTarget) => request(`${at(chat).base}/read`, noContent, { method: "POST" }),
  /** Tells the others that the student is typing. It shows for a few seconds. */
  sayTyping: (chat: ChatTarget) => request(`${at(chat).base}/typing`, noContent, { method: "POST" }),
  /** Takes back a message of the student's own, for everyone. */
  deleteDirectMessage: (id: string) => request(`/api/sent-messages/${id}`, noContent, { method: "DELETE" }),
  /** Puts a face on a message, or takes the student's off it. */
  reactTo: (id: string, face: ReactionFace | null) => request(`/api/sent-messages/${id}/reaction`, noContent, { method: "PUT", body: { face } }),
  /** The quizzes and decks that were sent to a group. */
  listGroupSets: (groupId: string, signal?: AbortSignal) => request(`/api/groups/${groupId}/sets`, directMessageListSchema, { signal }),
});
