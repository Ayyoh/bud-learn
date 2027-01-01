import { z } from "zod";
import { personSchema } from "./friends.ts";
import { groupRefSchema } from "./groups.ts";
import { idSchema } from "./ids.ts";
import { timeZoneSchema } from "./progress.ts";
import { achievementKeySchema } from "./rewards.ts";
import { setKindSchema } from "./sharing.ts";

// Messages between two friends and in study groups. Those with the tutor are in tutor.ts.

export const DIRECT_MESSAGE_MAX = 2000;
/** How many messages show at a time. */
export const DIRECT_MESSAGES_SHOWN = 40;
/** Far more than anyone types in a minute. */
export const DIRECT_MESSAGES_PER_MINUTE = 30;

export const sendDirectMessageSchema = z.object({
  /** Chosen by whoever sends it, so trying again after a lost connection doesn't send it twice. */
  id: idSchema,
  text: z.string().trim().min(1, "Write a message.").max(DIRECT_MESSAGE_MAX, `Use ${DIRECT_MESSAGE_MAX} characters or fewer.`),
  /** The message it answers. */
  replyTo: idSchema.nullable().default(null),
});
export type SendDirectMessage = z.infer<typeof sendDirectMessageSchema>;

/** What is sent along with a picture. The text can stay empty. */
export const sendPictureSchema = sendDirectMessageSchema.extend({ text: z.string().trim().max(DIRECT_MESSAGE_MAX, `Use ${DIRECT_MESSAGE_MAX} characters or fewer.`) });
export type SendPicture = z.infer<typeof sendPictureSchema>;
export const MESSAGE_PICTURES_PER_DAY = 50;
/** Pictures are made smaller than this on both sides, which still leaves notes readable. */
export const MESSAGE_PICTURE_MAX_SIDE = 1600;

/** Whether a message in a group asks the tutor something. */
export const asksBud = (text: string) => /(?<![\p{L}\p{N}_@])@bud(?![\p{L}\p{N}_])/iu.test(text);

export const muteSchema = z.object({ muted: z.boolean() });

/** How long after sending it a message can still be changed. */
export const EDIT_MESSAGE_MINUTES = 15;
/** The text can only stay empty next to a picture, which the server checks. */
export const editMessageSchema = sendPictureSchema.pick({ text: true });

/** How many messages stay pinned in a chat. One more takes the place of the oldest. */
export const PINS_MAX = 5;
export const pinSchema = z.object({ pinned: z.boolean() });

export const MESSAGE_SEARCH_MIN = 2;
export const MESSAGE_SEARCH_MAX = 100;
/** A message with the words that were searched for. */
export const foundMessageSchema = z.object({
  id: idSchema,
  /** Opens the chat around it. */
  position: z.number().int(),
  mine: z.boolean(),
  /** The name of whoever sent it. */
  from: z.string(),
  /** The part of it around those words. */
  text: z.string(),
  sentAt: z.iso.datetime(),
});
export type FoundMessage = z.infer<typeof foundMessageSchema>;
/** Newest first. */
export const foundMessageListSchema = z.array(foundMessageSchema);

export const SESSION_MINUTES = [30, 45, 60, 90, 120, 180] as const;
export const SESSION_MAX_DAYS_AHEAD = 180;
/** Members are reminded this long before a study session starts. */
export const SESSION_REMINDER_MINUTES = 10;
/** A time to study together, sent to a group. */
export const planSessionSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "Say what you will study.").max(120, "Use 120 characters or fewer."),
  startsAt: z.iso.datetime(),
  minutes: z.literal(SESSION_MINUTES),
  /** Where the student is, for the reminder in their planner. */
  timeZone: timeZoneSchema,
});
export type PlanSession = z.infer<typeof planSessionSchema>;
export const joinSessionSchema = z.object({ coming: z.boolean(), timeZone: timeZoneSchema });
export type JoinSession = z.infer<typeof joinSessionSchema>;

/** The faces Bud makes at a message. Each student has one at most on each. */
export const reactionFaces = ["happy", "love", "laugh", "wow", "sad", "sleepy"] as const;
export type ReactionFace = (typeof reactionFaces)[number];
export const reactSchema = z.object({ face: z.enum(reactionFaces).nullable() });

/** A quiz or deck that was sent. */
export const sentSetSchema = z.object({
  kind: setKindSchema,
  title: z.string(),
  /** What the sender got in it, as a challenge to do better. Only when they shared their result. */
  score: z.number().int().nullable(),
  /** Whether the student took a copy. For what they sent themselves, whether anyone did. */
  added: z.boolean(),
  /** How many took a copy. */
  addedBy: z.number().int(),
  /** For answering it between two friends. Only for whoever got it, until they do. */
  sharedId: idSchema.nullable(),
  /** Whether the student can take a copy from the group. */
  canAdd: z.boolean(),
});
export type SentSet = z.infer<typeof sentSetSchema>;

/** Something else that was shared. */
export const sentExtraSchema = z.discriminatedUnion("type", [
  /** An answer of the tutor, with the question it was given to. */
  z.object({ type: z.literal("answer"), question: z.string(), text: z.string() }),
  z.object({ type: z.literal("achievement"), key: achievementKeySchema }),
]);
export type SentExtra = z.infer<typeof sentExtraSchema>;

const senderSchema = personSchema.pick({ username: true, name: true, border: true, avatar: true });

/** A quiz a group takes together, each in their own time. */
export const groupQuizSchema = z.object({
  /** How many finished it. */
  finished: z.number().int(),
  /** The student's own copy, once they started. */
  quizId: idSchema.nullable(),
  /** Whether they can start: not while they have a copy, and not after the quiz was deleted. */
  canStart: z.boolean(),
  /** Everyone's first result, the best first. Null until the student has one too. */
  scores: z.array(senderSchema.extend({ score: z.number().int(), isMe: z.boolean() })).nullable(),
});
export type GroupQuiz = z.infer<typeof groupQuizSchema>;

export const studySessionSchema = z.object({
  title: z.string(),
  startsAt: z.iso.datetime(),
  minutes: z.number().int(),
  coming: z.array(senderSchema),
  isComing: z.boolean(),
});
export type StudySession = z.infer<typeof studySessionSchema>;

/** A message in short, for the list of chats and above an answer to it. */
export const messagePreviewSchema = z.object({
  mine: z.boolean(),
  /** The name of whoever sent it. */
  from: z.string(),
  /** For a study session, what it is about. */
  text: z.string(),
  set: sentSetSchema.pick({ kind: true, title: true, score: true }).nullable(),
  extra: z.enum(["answer", "achievement", "session"]).nullable(),
  picture: z.boolean(),
  deleted: z.boolean(),
});
export type MessagePreview = z.infer<typeof messagePreviewSchema>;

export const directMessageSchema = z.object({
  id: idSchema,
  /** Whether the student sent it. */
  mine: z.boolean(),
  /** Who sent it. For an answer from Bud, who asked. */
  from: senderSchema,
  /** Set for an answer from Bud. When it failed, the text says why. */
  bud: z.enum(["thinking", "done", "failed"]).nullable(),
  /** Empty when it is something that was shared, or deleted. */
  text: z.string(),
  set: sentSetSchema.nullable(),
  extra: sentExtraSchema.nullable(),
  /** Set when the quiz in `set` is one the group takes together. */
  groupQuiz: groupQuizSchema.nullable(),
  session: studySessionSchema.nullable(),
  /** The size a picture is kept at. It is opened by the id of the message. */
  picture: z.object({ width: z.number().int(), height: z.number().int() }).nullable(),
  /** The message it answers, as far as the student can see that. */
  replyTo: messagePreviewSchema.extend({ id: idSchema }).nullable(),
  reactions: z.array(z.object({ face: z.enum(reactionFaces), count: z.number().int(), mine: z.boolean() })),
  /** How many others have read it. Only for the student's own, and only from those who show that. */
  seenBy: z.number().int(),
  /** Its sender took it back. Nothing of it is left. */
  deleted: z.boolean(),
  /** Whether the student can take it back: their own messages, and answers from Bud that they asked for. */
  canDelete: z.boolean(),
  /** Whether it is something the student wrote, which they can change for a while. */
  canEdit: z.boolean(),
  edited: z.boolean(),
  pinned: z.boolean(),
  sentAt: z.iso.datetime(),
});
export type DirectMessage = z.infer<typeof directMessageSchema>;
export const directMessageListSchema = z.array(directMessageSchema);

/** What stays in view above a chat: a study session that isn't over, or a pinned message. */
export const pinnedMessageSchema = messagePreviewSchema.extend({
  id: idSchema,
  /** Opens the chat around it. */
  position: z.number().int(),
  /** When the session starts. Null for a pinned message. */
  startsAt: z.iso.datetime().nullable(),
});
export type PinnedMessage = z.infer<typeof pinnedMessageSchema>;

/** One of the two is set: the friend, or the group. */
const partner = { person: personSchema.nullable(), group: groupRefSchema.nullable() };

export const directChatSchema = z.object({
  ...partner,
  /** Whether they are friends or the student is in the group. Messages with a former friend can still be read. */
  canWrite: z.boolean(),
  /** Whether new messages stay quiet. */
  muted: z.boolean(),
  /** Oldest first. */
  messages: z.array(directMessageSchema),
  /** Asks for the messages before these. Null when there are none. */
  earlier: z.number().int().nullable(),
  /** Asks for those after them, when these aren't the latest. */
  later: z.number().int().nullable(),
  /** Study sessions, the soonest first, and then pinned messages, the latest pinned first. */
  pinned: z.array(pinnedMessageSchema),
});
export type DirectChat = z.infer<typeof directChatSchema>;

/** Everyone the student has messages with and all their groups, the latest first. */
export const directChatListSchema = z.array(
  z.object({
    ...partner,
    unread: z.number().int(),
    muted: z.boolean(),
    /** Null in a group where nobody wrote yet. */
    last: messagePreviewSchema.extend({ sentAt: z.iso.datetime() }).nullable(),
  }),
);
export type DirectChatSummary = z.infer<typeof directChatListSchema>[number];

/** Whether others see when the student has read their messages and is typing. Whoever hides it doesn't see it of others. */
export const showSeenSchema = z.object({ showSeen: z.boolean() });

/** How often someone who is typing says so, and how long after the last time it still shows. */
export const TYPING_SIGN_MS = 3_000;
export const TYPING_FOR_MS = 5_000;
/** The name of the event that says someone is typing. It isn't kept anywhere. */
export const TYPING = "typing";
export const typingSchema = z.object({
  username: z.string(),
  name: z.string(),
  /** Where they are typing, or null when it is to the student alone. */
  groupId: idSchema.nullable(),
});
export type Typing = z.infer<typeof typingSchema>;
