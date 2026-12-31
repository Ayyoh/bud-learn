import { z } from "zod";

/** What can change for a student while a page is open. The database triggers that announce changes use the same names. */
export const changeTopics = [
  "account",
  "profile",
  "look",
  "friends",
  "notifications",
  "messages",
  "groups",
  "reports",
  "sharing",
  "challenges",
  "battles",
  "rewards",
  "study",
  "documents",
  "subjects",
  "conversations",
  "planner",
  "drawings",
] as const;
export const changeTopicSchema = z.enum(changeTopics);
export type ChangeTopic = z.infer<typeof changeTopicSchema>;

/** Sent once the server is listening. Anything that changed before it has to be loaded again. */
export const CHANGES_READY = "ready";
