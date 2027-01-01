import { type AchievementKey, audiences, DEFAULT_PRIVACY } from "@budlearn/contracts";
import { jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { ownerId } from "../../infra/db/owner.ts";

const audience = (name: keyof typeof DEFAULT_PRIVACY) => text(name, { enum: audiences }).notNull().default(DEFAULT_PRIVACY[name]);

/** Who may see each part of a student's profile, and what it shows first. */
export const showcase = pgTable("showcase", {
  userId: ownerId().primaryKey(),
  level: audience("level"),
  streak: audience("streak"),
  achievements: audience("achievements"),
  subjects: audience("subjects"),
  results: audience("results"),
  battles: audience("battles"),
  coins: audience("coins"),
  pins: jsonb("pins").$type<AchievementKey[]>().notNull().default([]),
});
