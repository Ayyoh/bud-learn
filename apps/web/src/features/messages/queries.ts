import type { ChatTarget, DirectChatSummary } from "@budlearn/contracts";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { isNotFound } from "@/lib/errors";

const CHECK_MS = 30_000;

/** Everyone the student has messages with, and their groups. News comes in by itself, and asking now and then helps when that fails. */
export const directChatsQuery = queryOptions({
  queryKey: ["messages"],
  queryFn: ({ signal }) => api.listDirectChats(signal),
  refetchInterval: CHECK_MS,
});

const placeOf = (chat: ChatTarget) => ("groupId" in chat ? (["group", chat.groupId] as const) : (["with", chat.username] as const));
/** Tells chats apart. */
export const keyOf = (chat: ChatTarget) => placeOf(chat).join(" ");
export const isChat = ({ person, group }: DirectChatSummary, chat: ChatTarget) =>
  "groupId" in chat ? group?.id === chat.groupId : person?.username === chat.username;

/** The messages of a chat. The first page has the latest, and each one after it those before. */
export const directChatQuery = (chat: ChatTarget) =>
  infiniteQueryOptions({
    queryKey: ["messages", ...placeOf(chat)],
    queryFn: ({ pageParam, signal }) => api.getDirectChat(chat, pageParam, signal),
    initialPageParam: null as number | null,
    getNextPageParam: ({ earlier }) => earlier,
    retry: (failures, error) => !isNotFound(error) && failures < 2,
  });

/** The quizzes and decks that were sent to a group. */
export const groupSetsQuery = (groupId: string) =>
  queryOptions({
    queryKey: ["messages", "sets", groupId],
    queryFn: ({ signal }) => api.listGroupSets(groupId, signal),
  });
