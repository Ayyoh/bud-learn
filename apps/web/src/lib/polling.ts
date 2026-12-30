const POLL_MS = 1500;

/** For `refetchInterval`: checks back while the server is still working on something. */
export const pollWhile = (working: boolean | undefined) => (working ? POLL_MS : false);
