import { PLAIN_LOOK, type Rewards, type Wardrobe } from "@budlearn/contracts";
import { ApiError } from "@budlearn/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { ShopPage } from "./index";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const rewards = (coins: number, freezes = 0, extra: Partial<Rewards> = {}): Rewards => ({
  xp: 350,
  coins,
  todayXp: 0,
  streak: { current: 1, best: 1, week: [], freezes, lost: 0 },
  boosts: { xpUntil: null, quests: false },
  quests: [{ metric: "cards", target: 5, progress: 0 }],
  achievements: [],
  ...extra,
});

const openShop = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ShopPage />
    </QueryClientProvider>,
  );

it("asks before spending, buys with one id however often it is tried, and changes the look", async () => {
  const user = userEvent.setup();
  const getRewards = vi.spyOn(api, "getRewards").mockResolvedValue(rewards(130));
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  vi.spyOn(api, "getWardrobe").mockResolvedValue({ owned: ["ink", "crown"], look: PLAIN_LOOK });
  const bought: Wardrobe = { owned: ["ink", "crown", "glasses"], look: { ...PLAIN_LOOK, outfits: ["glasses"] } };
  const buyItem = vi.spyOn(api, "buyItem").mockResolvedValue(bought);
  const buyPowerUp = vi.spyOn(api, "buyPowerUp").mockRejectedValueOnce(new ApiError(409, "conflict", "You need 5 more coins.")).mockResolvedValue(null as never);
  const saveLook = vi.spyOn(api, "saveLook").mockImplementation(async (look) => ({ ...bought, look }));
  const { container } = openShop();
  const worn = () => container.querySelector('[data-testid="look"]');

  // Too expensive: it can be looked at, but not bought.
  await user.click(await screen.findByRole("button", { name: "Gold, 350 coins" }));
  const costly = screen.getByRole("alertdialog", { name: "Gold" });
  expect(costly.textContent).toContain("you need 220 more");
  expect(costly.querySelector('[data-border="gold"]')).toBeTruthy();
  expect(within(costly).queryByRole("button", { name: /^Buy/ })).toBeNull();
  await user.click(within(costly).getByRole("button", { name: "Close" }));

  await user.click(screen.getByRole("button", { name: "Glasses, 80 coins" }));
  expect(screen.getByRole("alertdialog").textContent).toContain("You'll have 50 coins left.");
  expect(buyItem).not.toHaveBeenCalled();
  getRewards.mockResolvedValue(rewards(150));
  await user.click(screen.getByRole("button", { name: "Buy for 80 coins" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(buyItem.mock.calls[0]?.[0]).toBe("glasses");
  expect(worn()?.querySelector('[data-outfits="glasses"]')).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Wear Double ring" }));
  await waitFor(() => expect(worn()?.querySelector('[data-border="ink"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: "Wear Crown" }));
  await waitFor(() => expect(worn()?.querySelector('[data-outfits="glasses crown"]')).toBeTruthy());
  await user.click(screen.getByRole("button", { name: "Take off Glasses" }));
  await waitFor(() => expect(saveLook.mock.lastCall?.[0]).toEqual({ ...PLAIN_LOOK, border: "ink", outfits: ["crown"] }));

  await user.click(screen.getByRole("button", { name: "Streak freeze, 100 coins" }));
  await user.click(screen.getByRole("button", { name: "Buy for 100 coins" }));
  expect((await screen.findByRole("alert")).textContent).toBe("You need 5 more coins.");
  getRewards.mockResolvedValue(rewards(50, 2));
  await user.click(screen.getByRole("button", { name: "Buy for 100 coins" }));
  expect(await screen.findByText("You have 2 of 2")).toBeTruthy();
  expect(buyPowerUp.mock.calls[0]?.[0].id).toBe(buyPowerUp.mock.calls[1]?.[0].id);
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Streak freeze/ })).toBeNull());
});

it("sells each power-up only while it is of use", async () => {
  const user = userEvent.setup();
  const offered = rewards(300, 0, { streak: { current: 0, best: 12, week: [], freezes: 0, lost: 12 } });
  const getRewards = vi.spyOn(api, "getRewards").mockResolvedValue(offered);
  vi.spyOn(api, "getCurrentUser").mockResolvedValue({ id: "1", name: "Ana", email: "a@b.c", createdAt: "2026-01-01T00:00:00.000Z" });
  vi.spyOn(api, "getWardrobe").mockResolvedValue({ owned: [], look: PLAIN_LOOK });
  const buyPowerUp = vi.spyOn(api, "buyPowerUp").mockResolvedValue(null as never);
  openShop();
  const list = within(await screen.findByRole("list", { name: "Power-ups" }));
  expect(list.getByRole("button", { name: "Streak repair, 250 coins" })).toBeTruthy();
  expect(list.getByText("Brings back your 12-day streak.")).toBeTruthy();
  await user.click(list.getByRole("button", { name: "Double XP, 100 coins" }));
  const boosts = { xpUntil: new Date(Date.now() + 1500).toISOString(), quests: true };
  getRewards.mockResolvedValue(rewards(200, 0, { boosts }));
  await user.click(screen.getByRole("button", { name: "Buy for 100 coins" }));
  expect(await list.findByText(/^On until/)).toBeTruthy();
  expect(buyPowerUp.mock.calls[0]?.[0].powerUp).toBe("xp_boost");
  expect(list.getByText("On for today")).toBeTruthy();
  expect(list.getByText("Nothing to repair")).toBeTruthy();
  expect(list.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Streak freeze, 100 coins"]);
  // It can be bought again as soon as it runs out, without loading anything.
  expect(await list.findByRole("button", { name: "Double XP, 100 coins" }, { timeout: 3000 })).toBeTruthy();
});
