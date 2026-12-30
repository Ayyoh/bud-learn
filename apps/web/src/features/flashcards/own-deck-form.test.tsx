import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { OwnDeckForm } from "./own-deck-form";

beforeEach(() => {
  vi.spyOn(api, "getCurrentUser").mockResolvedValue(null);
  vi.spyOn(api, "listSubjects").mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const show = (form: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>{form}</Suspense>
    </QueryClientProvider>,
  );

it("saves a deck the student wrote, keeping it through a failure and a reload", async () => {
  const create = vi
    .spyOn(api, "createOwnDeck")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ id: "new" });
  const onCreated = vi.fn();
  const user = userEvent.setup();
  const first = show(<OwnDeckForm onCreated={onCreated} />);
  // Enter in the title doesn't try to save.
  await user.type(await screen.findByLabelText("Title"), "Capitals{Enter}");
  expect(screen.queryByText("Enter a question.")).toBeNull();
  await user.type(screen.getByLabelText("Question"), "France?");
  await user.type(screen.getByLabelText("Answer"), "Paris");
  await user.click(screen.getByRole("button", { name: "Add card" }));
  await user.click(screen.getByRole("button", { name: "Save deck" }));
  const second = within(screen.getByRole("group", { name: "Card 2" }));
  expect(second.getByText("Enter a question.")).toBeTruthy();
  expect(document.activeElement).toBe(second.getByLabelText("Question"));
  expect(create).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Remove card 2" }));
  await user.click(screen.getByRole("button", { name: "Save deck" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't save the deck");

  first.unmount();
  show(<OwnDeckForm onCreated={onCreated} />);
  await user.click(await screen.findByRole("button", { name: "Save deck" }));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new"));
  expect(create.mock.calls[1]?.[0]).toEqual({
    title: "Capitals",
    topicId: null,
    cards: [{ front: "France?", back: "Paris", difficulty: "medium" }],
  });
  expect(sessionStorage).toHaveLength(0);
});
