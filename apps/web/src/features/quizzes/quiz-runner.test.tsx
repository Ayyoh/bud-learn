import { ApiError } from "@budlearn/api-client";
import type { AttemptDetail, QuizDetail } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { loadDraft, newDraft, saveDraft } from "./draft";
import { QuizRunner } from "./quiz-runner";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const [first, second] = ["5f0c1f0e-5f43-4a3e-9d51-0c3f0a4c7a01", "5f0c1f0e-5f43-4a3e-9d51-0c3f0a4c7a02"];
const quiz = {
  id: "quiz",
  questions: [
    { id: first, type: "multiple_choice", prompt: "Leaf color?", options: ["Red", "Green"] },
    { id: second, type: "short_answer", prompt: "Why?", options: [] },
  ],
} as unknown as QuizDetail;

function renderRunner() {
  const onFinished = vi.fn();
  function Page() {
    const [draft, setDraft] = useState(() => loadDraft("quiz") ?? newDraft());
    const update = (next: typeof draft) => {
      setDraft(next);
      saveDraft("quiz", next);
    };
    return <QuizRunner quiz={quiz} draft={draft} onDraft={update} onFinished={onFinished} />;
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  return onFinished;
}
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

it("walks through the questions, warns about gaps, and keeps answers when sending fails", async () => {
  const attempt = { id: "done" } as AttemptDetail;
  const send = vi
    .spyOn(api, "submitAttempt")
    .mockRejectedValueOnce(new ApiError(503, "internal_error", "Too busy."))
    .mockResolvedValue(attempt);
  const onFinished = renderRunner();

  await userEvent.click(screen.getByRole("radio", { name: "Green" }));
  await click("Next");
  expect(screen.getByText(/Question 2 of 2/)).toBe(document.activeElement);
  await click("Finish");
  expect(screen.getByRole("alert").textContent).toContain("1 question has no answer");
  expect(send).not.toHaveBeenCalled();

  // A reload in the middle brings everything back.
  cleanup();
  const onFinishedAfterReload = renderRunner();
  await userEvent.type(screen.getByRole("textbox"), "Chlorophyll");
  await click("Back");
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "Green" }).checked).toBe(true);
  await click("Next");
  await click("Finish");
  expect(screen.getByRole("alert").textContent).toContain("Too busy. Your answers are still here.");
  await click("Finish");

  expect(onFinishedAfterReload).toHaveBeenCalledWith(attempt);
  expect(onFinished).not.toHaveBeenCalled();
  const [sent, resent] = send.mock.calls.map(([, body]) => body);
  expect(resent).toEqual(sent);
  expect(sent?.answers).toEqual([
    { questionId: first, response: "Green" },
    { questionId: second, response: "Chlorophyll" },
  ]);
  expect(loadDraft("quiz")).toBeNull();
});
