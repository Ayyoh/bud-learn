import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "./api";
import { useListOrder } from "./use-list-order";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("shows a new order at once, keeps the last of several, and puts it back when saving fails", async () => {
  let saved = ["a", "b", "c"];
  const save = vi.spyOn(api, "saveOrder").mockImplementation(async (_list, ids) => {
    saved = ids;
    return null;
  });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(
    () => ({
      order: useListOrder("decks", ["decks"]),
      ids: useQuery({ queryKey: ["decks"], queryFn: () => saved.map((id) => ({ id })) }).data?.map(({ id }) => id),
    }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.ids).toEqual(["a", "b", "c"]));
  act(() => {
    result.current.order.onSort(["b", "a", "c"]);
    result.current.order.onSort(["c", "b", "a"]);
  });
  await waitFor(() => expect(result.current.ids).toEqual(["c", "b", "a"]));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(saved).toEqual(["c", "b", "a"]);

  save.mockRejectedValue(new Error("offline"));
  act(() => result.current.order.onSort(["a", "b", "c"]));
  await waitFor(() => expect(result.current.order.failed).toBe(true));
  await waitFor(() => expect(result.current.ids).toEqual(["c", "b", "a"]));
});
