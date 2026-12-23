import { z } from "zod";
import { sourceListSchema } from "./documents.ts";
import { idSchema } from "./ids.ts";

export const MESSAGE_MAX_LENGTH = 4000;

export const conversationSchema = z.object({
  id: idSchema,
  title: z.string(),
  topic: z.object({ id: idSchema, name: z.string(), subjectName: z.string() }).nullable(),
  /** The document this conversation is about, if it was started from one. */
  document: z.object({ id: idSchema, name: z.string() }).nullable(),
  updatedAt: z.iso.datetime(),
});
export const conversationListSchema = z.array(conversationSchema);

export const tutorMessageSchema = z.object({
  id: idSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  sources: sourceListSchema,
});
export const conversationDetailSchema = conversationSchema.extend({ messages: z.array(tutorMessageSchema) });

/** Sending an existing messageId again discards what followed it and asks for a new answer. */
export const sendMessageSchema = z.object({
  conversationId: idSchema,
  messageId: idSchema,
  text: z.string().trim().min(1, "Write a message.").max(MESSAGE_MAX_LENGTH, `Use ${MESSAGE_MAX_LENGTH} characters or fewer.`),
  /** Applied only when this message starts the conversation. */
  topicId: idSchema.nullable().default(null),
  /** Applied only when this message starts the conversation. */
  documentId: idSchema.nullable().default(null),
});

export type Conversation = z.infer<typeof conversationSchema>;
export type ConversationDetail = z.infer<typeof conversationDetailSchema>;
export type TutorMessage = z.infer<typeof tutorMessageSchema>;
export type SendMessage = z.infer<typeof sendMessageSchema>;
