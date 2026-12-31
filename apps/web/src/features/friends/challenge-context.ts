import { createContext } from "react";

/**
 * Challenges a friend, by username, on whatever page the student is. Battles build on friends and not the other way
 * around, so what this does is filled in from there.
 */
export const ChallengeContext = createContext<(username: string) => void>(() => {});
