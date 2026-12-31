import type { BattleSubject } from "@budlearn/contracts";
import { createContext } from "react";

/**
 * Challenges a friend, by username, on whatever page the student is. With a subject it asks them right away, without it the
 * student chooses one first. Battles build on friends and not the other way
 * around, so what this does is filled in from there.
 */
export const ChallengeContext = createContext<(username: string, subject?: BattleSubject) => void>(() => {});
