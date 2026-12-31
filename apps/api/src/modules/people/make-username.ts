import { randomInt } from "node:crypto";
import { USERNAME_MAX, usernameSchema } from "@budlearn/contracts";

const DIGITS = 6;

/** A username made from a name, such as ana_reyes. With `numbered` it ends in random digits, for when that one is taken. */
export function makeUsername(name: string, numbered = false): string {
  const cut = (text: string, length: number) => text.slice(0, length).replace(/_+$/, "");
  const plain = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[_0-9]+/, "");
  const username = cut(plain, USERNAME_MAX);
  if (!numbered && usernameSchema.safeParse(username).success) return username;
  // Some names have no letters from a to z.
  return `${cut(plain, USERNAME_MAX - DIGITS - 1) || "student"}_${randomInt(10 ** (DIGITS - 1), 10 ** DIGITS)}`;
}
