import { ApiError } from "@budlearn/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { Upload } from "./upload";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("uploads the files it can and says what is wrong with the rest", async () => {
  const send = vi
    .spyOn(api, "uploadDocument")
    .mockRejectedValueOnce(new ApiError(409, "conflict", "You can keep 100 documents. Delete one first."))
    .mockResolvedValue({} as Awaited<ReturnType<typeof api.uploadDocument>>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Upload />
    </QueryClientProvider>,
  );
  const big = new File(["x"], "big.pdf");
  Object.defineProperty(big, "size", { value: 21 * 1024 * 1024 });
  const files = [new File(["a"], "full.txt"), new File(["b"], "Notes.PDF"), new File(["c"], "slides.pptx"), big];
  await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText("Choose documents to upload"), files);

  const problems = (await screen.findByRole("alert")).textContent;
  expect(problems).toContain("full.txt: You can keep 100 documents.");
  expect(problems).toContain("slides.pptx: This type of file isn't supported.");
  expect(problems).toContain("big.pdf: This file is larger than 20 MB.");
  expect(send.mock.calls.map(([file]) => file.name)).toEqual(["full.txt", "Notes.PDF"]);
});
