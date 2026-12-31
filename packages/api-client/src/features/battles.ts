import {
  type AnswerBattle,
  battleOverviewSchema,
  battleRefSchema,
  battleSchema,
  battleSearchSchema,
  challengeListSchema,
  type JoinBattle,
  type SearchBattle,
} from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const battles = ({ request }: Http) => ({
  getBattles: (signal?: AbortSignal) => request("/api/battles", battleOverviewSchema, { signal }),
  /** Call it every second or two while waiting: a student who goes quiet is taken off the list. */
  searchBattle: (search: SearchBattle, signal?: AbortSignal) =>
    request("/api/battles/search", battleSearchSchema, { method: "POST", body: search, signal }),
  /** Returns the battle when someone was found just before. */
  leaveBattleSearch: () => request("/api/battles/search", battleRefSchema, { method: "DELETE" }),
  /** Friends who are waiting for the student right now. Their code joins the battle. */
  listChallenges: (signal?: AbortSignal) => request("/api/battles/challenges", challengeListSchema, { signal }),
  declineChallenge: (code: string) => request(`/api/battles/challenges/${encodeURIComponent(code)}`, noContent, { method: "DELETE" }),
  joinBattle: (join: JoinBattle) => request("/api/battles/join", battleRefSchema, { method: "POST", body: join }),
  /** Also tells the server that the student is still there. Questions open by themselves, so keep asking. */
  getBattle: (id: string, signal?: AbortSignal) => request(`/api/battles/${id}`, battleSchema, { signal }),
  answerBattle: (id: string, answer: AnswerBattle) =>
    request(`/api/battles/${id}/answers`, battleSchema, { method: "POST", body: answer }),
  giveUpBattle: (id: string) => request(`/api/battles/${id}/give-up`, battleSchema, { method: "POST" }),
});
