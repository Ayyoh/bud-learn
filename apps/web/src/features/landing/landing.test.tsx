import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { currentUserQuery } from "@/features/auth";
import { routeTree } from "@/routeTree.gen";

beforeEach(() => void vi.stubGlobal("scrollTo", vi.fn()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(path: string, user: object | null = null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(currentUserQuery.queryKey, user as never);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient },
  });
  return {
    router,
    show: () =>
      render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router as never} />
        </QueryClientProvider>,
      ),
  };
}

it("welcomes visitors at the plain address, with both ways in at the top", async () => {
  const { router, show } = open("/");
  show();
  expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain("Meet Bud");
  expect(router.history.location.pathname).toBe("/");
  expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/sign-in");
  expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/sign-up");
  expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
});

it("gives a hint for a wrong answer and celebrates the right one", async () => {
  open("/").show();
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Oxygen" }));
  expect(screen.getByRole("status").textContent).toContain("So close!");
  await user.click(screen.getByRole("button", { name: "Carbon dioxide" }));
  expect(screen.getByRole("status").textContent).toContain("XP");
});

it("loads the video only when asked", async () => {
  const { container } = open("/").show();
  const play = await screen.findByRole("button", { name: "Play the video" });
  expect(container.querySelector("video")).toBeNull();
  await userEvent.click(play);
  expect(container.querySelector("video")?.getAttribute("src")).toBe("/budlearn.mp4");
});

it.each(["/progress", "/quizzes", "/documents", "/messages", "/shop", "/battles", "/planner", "/friends"])(
  "asks visitors to sign in before %s",
  async (path) => {
    const { router } = open(path);
    await router.load();
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toEqual({ redirect: path });
  },
);

it("takes signed-in students straight to Home", async () => {
  const { router } = open("/welcome", { id: "1", name: "Ana", email: "ana@example.com" });
  await router.load();
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});
