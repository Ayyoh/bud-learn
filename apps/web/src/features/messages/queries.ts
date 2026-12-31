import type { ChatSpan } from "@budlearn/api-client";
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

/**
 * The messages of a chat. The first page has the latest, and each one after it those before. With `around` it starts with
 * those on both sides of that position, and goes on from there in both directions.
 */
export const directChatQuery = (chat: ChatTarget, around: number | null = null) =>
  infiniteQueryOptions({
    queryKey: ["messages", ...placeOf(chat), ...(around === null ? [] : [around])],
    queryFn: ({ pageParam, signal }) => api.getDirectChat(chat, pageParam, signal),
    initialPageParam: (around === null ? null : { around }) as ChatSpan | null,
    getNextPageParam: ({ earlier }) => (earlier === null ? null : { before: earlier }),
    getPreviousPageParam: ({ later }) => (later === null ? null : { after: later }),
    retry: (failures, error) => !isNotFound(error) && failures < 2,
  });

/** The quizzes and decks that were sent to a group. */
export const groupSetsQuery = (groupId: string) =>
  queryOptions({
    queryKey: ["messages", "sets", groupId],
    queryFn: ({ signal }) => api.listGroupSets(groupId, signal),
  });

/** Messages of a chat with these words in them. */
export const chatSearchQuery = (chat: ChatTarget, words: string) =>
  queryOptions({
    queryKey: ["messages", "search", ...placeOf(chat), words],
    queryFn: ({ signal }) => api.searchDirectChat(chat, words, signal),
  });
