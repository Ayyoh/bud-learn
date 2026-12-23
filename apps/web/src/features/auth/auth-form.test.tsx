import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { authClient } from "./auth-client";
import { AuthForm } from "./auth-form";
import { currentUserQuery } from "./current-user";

const ana = { id: "1", name: "Ana", email: "ana@example.com", createdAt: "2026-01-01T00:00:00.000Z" };
const signUp = vi.fn();
const signIn = vi.fn();

vi.mock("./auth-client", () => ({ authClient: { signUp: { email: vi.fn() }, signIn: { email: vi.fn() } } }));

beforeEach(() => {
  signUp.mockReset().mockResolvedValue({ data: {}, error: null });
  signIn.mockReset().mockResolvedValue({ data: {}, error: null });
  vi.mocked(authClient.signUp.email).mockImplementation(signUp);
  vi.mocked(authClient.signIn.email).mockImplementation(signIn);
  vi.spyOn(api, "getCurrentUser").mockResolvedValue(ana);
});
afterEach(cleanup);

function renderForm(mode: "sign-in" | "sign-up", redirectTo?: string) {
  const root = createRootRoute();
  const paths = ["/", "/sign-in", "/sign-up", "/settings"];
  const routeTree = root.addChildren(paths.map((path) => createRoute({ getParentRoute: () => root, path })));
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [`/${mode}`] }) });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterContextProvider router={router as never}>
        <AuthForm mode={mode} redirectTo={redirectTo} />
      </RouterContextProvider>
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

it("explains invalid fields and sends nothing", async () => {
  renderForm("sign-up");
  await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));

  expect(screen.getByText("Enter your name.")).toBeTruthy();
  expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
  expect(screen.getByText("Use at least 8 characters.")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  expect(signUp).not.toHaveBeenCalled();
});

it("shows why sign-in failed", async () => {
  signIn.mockResolvedValue({ data: null, error: { status: 401, message: "Invalid email or password" } });
  renderForm("sign-in");
  await userEvent.type(screen.getByLabelText("Email"), ana.email);
  await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect((await screen.findByRole("alert")).textContent).toBe("Invalid email or password");
});

it("loads the student and returns to the requested page after sign-in", async () => {
  const { router, queryClient } = renderForm("sign-in", "/settings");
  await userEvent.type(screen.getByLabelText("Email"), ana.email);
  await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

  await vi.waitFor(() => expect(router.history.location.pathname).toBe("/settings"));
  expect(queryClient.getQueryData(currentUserQuery.queryKey)).toEqual(ana);
});
