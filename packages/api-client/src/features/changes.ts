import type { Http } from "../http.ts";

export const changes = ({ baseUrl }: Http) => ({
  /** For an `EventSource`: each message names a `ChangeTopic` that changed for the student. */
  changesUrl: `${baseUrl}/api/changes`,
});
