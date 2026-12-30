import { difficulties, NEW_CARD, type Origin, reviewRatings } from "@budlearn/contracts";
import { index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { studySetId } from "../study/schema.ts";

export const flashcard = pgTable(
  "flashcard",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setId: studySetId(),
    position: integer("position").notNull(),
    front: text("front").notNull(),
    back: text("back").notNull(),
    difficulty: text("difficulty", { enum: difficulties }).notNull(),
    origin: jsonb("origin").$type<Origin>(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    intervalDays: integer("interval_days").notNull().default(NEW_CARD.intervalDays),
    ease: real("ease").notNull().default(NEW_CARD.ease),
    streak: integer("streak").notNull().default(NEW_CARD.streak),
    reviewCount: integer("review_count").notNull().default(0),
    missedCount: integer("missed_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("flashcard_set_position_idx").on(table.setId, table.position),
    index("flashcard_due_idx").on(table.setId, table.dueAt),
  ],
);

/** Every time a student rated a card. */
export const flashcardReview = pgTable(
  "flashcard_review",
  {
    id: uuid("id").primaryKey(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => flashcard.id, { onDelete: "cascade" }),
    rating: text("rating", { enum: reviewRatings }).notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("flashcard_review_card_idx").on(table.cardId, table.reviewedAt)],
);
