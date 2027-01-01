import { queryOptions } from "@tanstack/react-query";
import { authClient } from "./auth-client";

export interface Account {
  id: string;
  name: string;
  email: string;
  /** Names the account's session when switching. Useless without the cookie that goes with it. */
  token: string;
}

async function unwrap<T>(request: Promise<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error || data === null) throw new Error("The request failed.");
  return data;
}

const listAccounts = async (): Promise<Account[]> =>
  (await unwrap(authClient.multiSession.listDeviceSessions())).map(({ session, user }) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    token: session.token,
  }));

/** Every account signed in on this browser. */
export const accountsQuery = queryOptions({ queryKey: ["accounts"], queryFn: listAccounts });

const CHANGED = "account-changed";
const otherTabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("budlearn-account");

/** Starts over at `path` as whoever is signed in now. A full page load drops everything cached for the last account. */
export function startOver(path: string) {
  // Tabs share one sign-in, so the others would go on showing one account while saving to another.
  otherTabs?.postMessage(CHANGED);
  window.location.assign(path);
}

/** Starts this tab over when the account changes in another one. */
export function followOtherTabs() {
  const handleMessage = () => window.location.assign("/");
  otherTabs?.addEventListener("message", handleMessage);
  return () => otherTabs?.removeEventListener("message", handleMessage);
}

export async function switchAccount(token: string) {
  await unwrap(authClient.multiSession.setActive({ sessionToken: token }));
  startOver("/");
}

/** Signs out of the current account. Another one signed in on this browser takes its place. */
export async function signOut() {
  // Listing first makes sure the current session is one that can be ended on its own.
  await listAccounts();
  const { session } = await unwrap(authClient.getSession());
  await unwrap(authClient.multiSession.revoke({ sessionToken: session.token }));
  startOver("/sign-in");
}

export async function signOutOfAll() {
  await unwrap(authClient.signOut());
  startOver("/sign-in");
}
