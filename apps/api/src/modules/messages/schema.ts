import { reactionFaces, type SentExtra } from "@budlearn/contracts";
import { sql } from "drizzle-orm";
import { type AnyPgColumn, bigserial, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";
import { user } from "../auth/schema.ts";
import { studyGroup } from "../groups/schema.ts";
import { studySet } from "../study/schema.ts";

/** A picture in file storage. */
export interface StoredPicture {
  id: string;
  width: number;
  height: number;
}
/** Where the picture of a message is kept. */
export const messagePictureKey = (userId: string, id: string) => `messages/${userId}/${id}`;

/** A message to another student or a group: text, a quiz or deck, or something else that was shared. */
export const directMessage = pgTable(
  "direct_message",
  {
    id: uuid("id").primaryKey(),
    position: bigserial("position", { mode: "number" }).notNull(),
    /** Who sent it. */
    userId: ownerId(),
    /** Whom it is for, or the group it is in. */
    toId: text("to_id").references(() => user.id, { onDelete: "cascade" }),
    groupId: uuid("group_id").references(() => studyGroup.id, { onDelete: "cascade" }),
    text: text("text").notNull().default(""),
    /** The quiz or deck that was sent. Its kind and title stay after it is deleted. */
    setId: uuid("set_id").references(() => studySet.id, { onDelete: "set null" }),
    setKind: text("set_kind", { enum: ["quiz", "deck"] }),
    setTitle: text("set_title").notNull().default(""),
    /** What the sender got in the quiz, when they shared that. */
    setScore: integer("set_score"),
    /** Between two students. In a group, `message_copy` says who added it. */
    setAdded: boolean("set_added").notNull().default(false),
    extra: jsonb("extra").$type<SentExtra>(),
    picture: jsonb("picture").$type<StoredPicture>(),
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => directMessage.id, { onDelete: "set null" }),
    /** Whether the group takes the quiz in it together. Then `message_copy` has the scores. */
    isGroupQuiz: boolean("is_group_quiz").notNull().default(false),
    /** For a study session of a group. The text says what it is about. */
    sessionStart: timestamp("session_start", { withTimezone: true }),
    sessionMinutes: integer("session_minutes"),
    /** Set for an answer from Bud. Then the one who sent it is whoever asked. */
    bud: text("bud", { enum: ["thinking", "done", "failed"] }),
    /** Between two students. In a group, each member has a place up to which they have read. */
    readAt: timestamp("read_at", { withTimezone: true }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    /** Taken back by its sender, and emptied. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("direct_message_sent_idx").on(table.userId, table.toId, table.position),
    index("direct_message_received_idx").on(table.toId, table.userId, table.position),
    index("direct_message_unread_idx").on(table.toId).where(sql`${table.readAt} is null`),
    index("direct_message_set_idx").on(table.setId),
    index("direct_message_reply_idx").on(table.replyToId),
    index("direct_message_group_idx").on(table.groupId, table.position),
    index("direct_message_pinned_idx").on(table.groupId, table.toId).where(sql`${table.pinnedAt} is not null`),
    index("direct_message_session_idx").on(table.groupId, table.sessionStart).where(sql`${table.sessionStart} is not null`),
    check("direct_message_one_place", sql`(${table.toId} is null) <> (${table.groupId} is null)`),
  ],
);

const messageId = () =>
  uuid("message_id")
    .notNull()
    .references(() => directMessage.id, { onDelete: "cascade" });

export const messageReaction = pgTable(
  "message_reaction",
  { messageId: messageId(), userId: ownerId(), face: text("face", { enum: reactionFaces }).notNull() },
  (table) => [primaryKey({ columns: [table.messageId, table.userId] })],
);

/** Who took a copy of a quiz or deck that was sent to a group. */
export const messageCopy = pgTable(
  "message_copy",
  {
    messageId: messageId(),
    userId: ownerId(),
    // Only for a quiz that the group takes together, which its sender has a row for too.
    /** The quiz they take, which is their own. */
    setId: uuid("set_id").references(() => studySet.id, { onDelete: "set null" }),
    /** Percent, of the first time they finished it. */
    score: integer("score"),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.userId] }), index("message_copy_set_idx").on(table.setId)],
);

/** Who comes to a study session. */
export const sessionMember = pgTable("session_member", { messageId: messageId(), userId: ownerId() }, (table) => [
  primaryKey({ columns: [table.messageId, table.userId] }),
]);

/** People whose messages stay quiet for a student. For a group, that is in `study_group_member`. */
export const mutedPerson = pgTable(
  "muted_person",
  {
    userId: ownerId(),
    personId: text("person_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.personId] })],
);
