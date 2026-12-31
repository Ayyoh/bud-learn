import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccountMenu } from "./account-menu";
import { authClient } from "./auth-client";
import { SignOut } from "./sign-out";

vi.mock("./auth-client", () => ({
  authClient: {
    getSession: vi.fn(),
    signOut: vi.fn(),
    multiSession: { listDeviceSessions: vi.fn(), setActive: vi.fn(), revoke: vi.fn() },
  },
}));

const ana = { id: "1", name: "Ana Reyes", email: "ana@example.com", createdAt: "2026-01-01T00:00:00.000Z" };
const ben = { ...ana, id: "2", name: "Ben", email: "ben@example.com" };
const sessionOf = (user: typeof ana) => ({ user, session: { token: `token-${user.id}` } });
const reply = (data: unknown) => ({ data, error: null }) as never;
const failure = { data: null, error: { status: 401 } } as never;
const assign = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("location", { ...window.location, assign });
  vi.mocked(authClient.multiSession.listDeviceSessions).mockResolvedValue(reply([ana, ben].map(sessionOf)));
  vi.mocked(authClient.getSession).mockResolvedValue(reply(sessionOf(ana)));
  vi.mocked(authClient.multiSession.revoke).mockResolvedValue(reply({ status: true }));
  vi.mocked(authClient.signOut).mockResolvedValue(reply({ success: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(content: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterContextProvider router={router as never}>{content}</RouterContextProvider>
    </QueryClientProvider>,
  );
}

it("switches accounts from a menu that opens on hover", async () => {
  vi.mocked(authClient.multiSession.setActive).mockResolvedValueOnce(failure).mockResolvedValue(reply({}));
  const user = userEvent.setup();
  show(<AccountMenu user={ana} />);
  await user.click(screen.getByRole("button", { name: /Ana Reyes/ }));
  expect(screen.getByRole("menuitem", { name: "Profile" }).getAttribute("href")).toBe("/?window=profile");
  expect(screen.queryByRole("menuitemradio")).toBeNull();

  await user.hover(screen.getByRole("menuitem", { name: "Switch account" }));
  const other = await screen.findByRole("menuitemradio", { name: /Ben/ });
  expect(screen.getByRole("menuitemradio", { name: /Ana Reyes/ }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("menuitem", { name: "Add account" })).toBeTruthy();

  // There is no layout here, so moving the mouse across would look like leaving the menu.
  fireEvent.click(other);
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't switch");
  expect(assign).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("menuitemradio", { name: /Ben/ }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  expect(authClient.multiSession.setActive).toHaveBeenLastCalledWith({ sessionToken: "token-2" });
});

it("signs out of one account, or of all of them", async () => {
  const user = userEvent.setup();
  show(<SignOut />);
  await screen.findByRole("button", { name: "Sign out of all accounts" });
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/sign-in"));
  expect(authClient.multiSession.revoke).toHaveBeenCalledWith({ sessionToken: "token-1" });
  expect(authClient.signOut).not.toHaveBeenCalled();

  cleanup();
  show(<SignOut />);
  await user.click(await screen.findByRole("button", { name: "Sign out of all accounts" }));
  await waitFor(() => expect(authClient.signOut).toHaveBeenCalled());
});
