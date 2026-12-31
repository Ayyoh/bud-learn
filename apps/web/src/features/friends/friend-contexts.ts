import type { ChatTarget } from "@budlearn/contracts";
import { createContext } from "react";

// What else students can do with a friend, on whatever page they are. Like challenges, these belong to features that build on
// friends, and are filled in from there.

/** Opens the messages with a friend, by username. */
export const MessageContext = createContext<(username: string) => void>(() => {});

/** Lets the student choose a quiz or deck to send to a friend or a group, or a quiz for a group to take together. */
export const SendSetContext = createContext<(receiver: { to: ChatTarget; name: string; isGroupQuiz?: boolean }) => void>(() => {});

/** Lets the student tell the moderators about someone, or about one of their messages. */
export const ReportContext = createContext<(about: { username: string; name: string; messageId?: string }) => void>(() => {});
