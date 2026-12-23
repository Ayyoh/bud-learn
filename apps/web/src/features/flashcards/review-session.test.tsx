import { type Flashcard, NEW_CARD, nextSchedule } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { nextReviewLabel } from "./interval";
import { ReviewSession } from "./review-session";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const card = (id: string): Flashcard => ({
  id,
  deckId: "deck",
  front: `Front ${id}`,
  back: `Back ${id}`,
  difficulty: "easy",
  origin: null,
  schedule: { ...NEW_CARD, dueAt: "2026-01-01T00:00:00.000Z" },
  reviewCount: 0,
  missedCount: 0,
  oftenMissed: false,
});

it("brings a forgotten card back at the end, and never sends one rating twice", async () => {
  const review = vi
    .spyOn(api, "reviewFlashcard")
    .mockRejectedValueOnce(new Error("offline"))
    .mockImplementation(async (id) => card(id));
  const onDone = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReviewSession cards={[card("A"), card("B")]} onDone={onDone} />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  // Rating does nothing before the answer is showing.
  await user.keyboard("3");
  expect(review).not.toHaveBeenCalled();

  await user.keyboard(" 1");
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't save");
  await user.click(screen.getByRole("button", { name: /Forgot/ }));
  await screen.findByText("Front B");
  expect(review.mock.calls[0]).toEqual(review.mock.calls[1]);

  await user.click(screen.getByRole("button", { name: "Show answer" }));
  await user.click(screen.getByRole("button", { name: /Good/ }));
  await screen.findByText("Front A");
  expect(screen.getByText("1 of 2 done")).toBeTruthy();
  await user.keyboard(" 3");
  await waitFor(() => expect(onDone).toHaveBeenCalledWith({ reviewed: 2, forgotten: 1 }));
});

it("says when a card will come back", () => {
  const fresh = card("A");
  expect(nextReviewLabel(fresh, "again")).toBe("Soon");
  expect(nextReviewLabel(fresh, "good")).toBe("1 day");
  let schedule = NEW_CARD;
  for (let review = 0; review < 5; review += 1) schedule = nextSchedule(schedule, "good");
  expect(nextReviewLabel({ ...fresh, schedule: { ...fresh.schedule, ...schedule } }, "good")).toBe("4 months");
});
