import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OwnDeckForm } from "@/features/flashcards/own-deck-form";
import { OwnQuizForm } from "@/features/quizzes/own-quiz-form";
import { api } from "@/lib/api";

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

it("builds a quiz from every kind of question", async () => {
  const create = vi.spyOn(api, "createOwnQuiz").mockResolvedValue({ id: "new" });
  const onCreated = vi.fn();
  const user = userEvent.setup();
  show(<OwnQuizForm onCreated={onCreated} />);
  const save = () => user.click(screen.getByRole("button", { name: "Save quiz" }));
  const question = (number: number) => within(screen.getByRole("group", { name: `Question ${number}` }));
  const add = async (number: number, kind: string) => {
    await user.click(screen.getByRole("button", { name: "Add question" }));
    await user.selectOptions(question(number).getByLabelText("Kind of question"), kind);
  };

  await user.type(await screen.findByLabelText("Title"), "Mine");
  await user.type(question(1).getByLabelText("Question"), "Pick B");
  for (const [index, text] of ["A", "x", "B"].entries()) {
    await user.type(question(1).getByLabelText(`Choice ${index + 1}`), text);
  }
  await user.click(question(1).getByRole("button", { name: "Remove choice 4" }));
  await save();
  expect(question(1).getByText("Mark the right choice.")).toBeTruthy();
  await user.click(question(1).getByLabelText("Choice 3 is right"));
  // The right choice stays right when one before it goes.
  await user.click(question(1).getByRole("button", { name: "Remove choice 2" }));

  await add(2, "True or false");
  await user.type(question(2).getByLabelText("Statement"), "Ice floats");
  await save();
  expect(question(2).getByText("Choose True or False.")).toBeTruthy();
  await user.click(question(2).getByLabelText("True"));

  await add(3, "Identification");
  await user.type(question(3).getByLabelText("Question"), "Cell power plant");
  await user.type(question(3).getByLabelText("Right answer"), "Mitochondria");
  const others = question(3).getByLabelText("Also accept (optional)");
  await user.click(others);
  await user.paste("y".repeat(201));
  await save();
  expect(question(3).getByText("Use 200 characters or fewer.")).toBeTruthy();
  await user.clear(others);
  await user.type(others, "mitochondrion, , mt");

  await add(4, "Short answer");
  await user.type(question(4).getByLabelText("Question"), "Why?");
  await user.type(question(4).getByLabelText(/A full answer/), "Because.");
  await user.type(question(4).getByLabelText("Explanation (optional)"), "It is so.");
  await save();
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith("new"));
  expect(create.mock.calls[0]?.[0]).toEqual({
    title: "Mine",
    topicId: null,
    difficulty: "medium",
    questions: [
      { type: "multiple_choice", prompt: "Pick B", explanation: "", options: ["A", "B"], correct: 1 },
      { type: "true_false", prompt: "Ice floats", explanation: "", answer: "True" },
      { type: "identification", prompt: "Cell power plant", explanation: "", answer: "Mitochondria", accepted: ["mitochondrion", "mt"] },
      { type: "short_answer", prompt: "Why?", explanation: "It is so.", answer: "Because." },
    ],
  });
});
