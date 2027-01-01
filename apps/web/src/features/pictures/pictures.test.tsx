import { NO_PICTURES, PLAIN_LOOK } from "@budlearn/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { picturesQuery } from "@/features/look";
import { api } from "@/lib/api";
import { cropFor, moveBy, WHOLE_VIEW } from "./crop";
import { PictureButton } from "./index";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("crops to the shape, zooms on the same spot, and stays inside the picture", () => {
  // Twice as wide as high.
  expect(cropFor(2, 1, WHOLE_VIEW)).toEqual({ left: 0.25, top: 0, width: 0.5, height: 1 });
  expect(cropFor(0.5, 1, WHOLE_VIEW)).toEqual({ left: 0, top: 0.25, width: 1, height: 0.5 });
  const crop = cropFor(2, 1, { x: 0.5, y: 0.5, zoom: 2 });
  expect(crop).toEqual({ left: 0.375, top: 0.25, width: 0.25, height: 0.5 });
  expect(moveBy(crop, { x: 0.5, y: 0.5, zoom: 2 }, 1, 0)).toEqual({ x: 0.75, y: 0.5, zoom: 2 });
  expect(moveBy(crop, { x: 0.5, y: 0.5, zoom: 2 }, 99, -99)).toEqual({ x: 0.875, y: 0.25, zoom: 2 });
  expect(cropFor(2, 1, { x: 1, y: 0, zoom: 1 })).toEqual({ left: 0.5, top: 0, width: 0.5, height: 1 });
});

it("refuses other files, sends the chosen part, and removes the picture", async () => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:me", revokeObjectURL: vi.fn() }));
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      naturalWidth = 400;
      naturalHeight = 200;
      decode = async () => {};
    },
  );
  vi.spyOn(api, "getPictures").mockResolvedValue(NO_PICTURES);
  vi.spyOn(api, "getWardrobe").mockResolvedValue({ owned: [], look: PLAIN_LOOK });
  const saved = { avatar: "7b1e8f38-6f0e-4b7f-9d5a-0c1d2e3f4a5b", banner: null };
  const upload = vi.spyOn(api, "uploadPicture").mockRejectedValueOnce(new Error("offline")).mockResolvedValue(saved);
  const remove = vi.spyOn(api, "removePicture").mockResolvedValue(NO_PICTURES);
  const user = userEvent.setup({ applyAccept: false });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <PictureButton kind="avatar" aria-label="Change profile picture" />
    </QueryClientProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Change profile picture" }));
  const input = screen.getByLabelText("Choose a picture", { selector: "input" });
  await user.upload(input, new File(["x"], "notes.pdf", { type: "application/pdf" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Use a PNG, JPG");
  expect(screen.queryByRole("button", { name: "Remove current" })).toBeNull();

  const photo = new File(["x"], "me.png", { type: "image/png" });
  await user.upload(input, photo);
  fireEvent.keyDown(await screen.findByRole("group", { name: /^Picture/ }), { key: "ArrowRight" });
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't save it");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(upload).toHaveBeenLastCalledWith("avatar", photo, { left: 0.275, top: 0, width: 0.5, height: 1 });
  expect(queryClient.getQueryData(picturesQuery.queryKey)).toEqual(saved);

  await user.click(screen.getByRole("button", { name: "Change profile picture" }));
  await user.click(screen.getByRole("button", { name: "Remove current" }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith("avatar"));
});
