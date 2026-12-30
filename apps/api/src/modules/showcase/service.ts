import { type AchievementKey, ACTIVITY_WEEKS, addDays, type Audience, type Privacy, type ProfileCard } from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import { AppError, notFound } from "../../core/errors.ts";
import type { BattleService } from "../battles/index.ts";
import type { PictureService } from "../pictures/index.ts";
import type { ProgressService } from "../progress/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { ShopService } from "../shop/index.ts";
import type { StatisticsFeature } from "../statistics/index.ts";
import type { ShowcaseRepository } from "./repository.ts";

interface ShowcaseDependencies {
  showcases: ShowcaseRepository;
  rewards: RewardService;
  shop: ShopService;
  battles: BattleService;
  pictures: PictureService;
  progress: ProgressService;
  statistics: StatisticsFeature["repository"];
}

/** Whether someone who looks as `viewer` may see what is shared with `audience`. */
const maySee = (viewer: Audience, audience: Audience) =>
  viewer === "me" || audience === "everyone" || (viewer === "friends" && audience === "friends");

export function createShowcaseService({ showcases, rewards, shop, battles, pictures, progress, statistics }: ShowcaseDependencies) {
  return {
    /**
     * A student's profile for someone who is them, a friend or anyone else. Hidden parts are left out here rather than on
     * the page, so nobody can find them in what is sent.
     */
    async card(ownerId: string, viewer: Audience, timeZone: string, now = new Date()): Promise<ProfileCard> {
      const since = addDays(dayIn(timeZone)(now), -7 * ACTIVITY_WEEKS);
      const [owner, { privacy, pins }, look, ownPictures, earned, days, subjects, counts, record] = await Promise.all([
        showcases.owner(ownerId),
        showcases.settings(ownerId),
        shop.look(ownerId),
        pictures.list(ownerId),
        rewards.find(ownerId, timeZone, now),
        rewards.earnedDays(ownerId, since),
        progress.subjects(ownerId),
        statistics.find(ownerId),
        battles.record(ownerId),
      ]);
      if (!owner) throw notFound();
      const shown = <T>(part: keyof Privacy, value: T) => (maySee(viewer, privacy[part]) ? value : null);
      const { quizzes, flashcards } = counts;
      return {
        name: owner.name,
        joinedAt: owner.createdAt.toISOString(),
        look,
        pictures: ownPictures,
        level: shown("level", { xp: earned.xp }),
        streak: shown("streak", { current: earned.streak.current, best: earned.streak.best, days }),
        achievements: shown("achievements", {
          pins,
          unlocked: earned.achievements.flatMap(({ key, unlockedAt }) => (unlockedAt ? [{ key, unlockedAt }] : [])),
        }),
        subjects: shown("subjects", subjects),
        results: shown("results", {
          quizzesTaken: quizzes.attemptCount,
          averageScore: quizzes.averageScore,
          bestScore: quizzes.bestScore,
          cardsReviewed: flashcards.reviewCount,
          rememberedPercent: flashcards.rememberedPercent,
          cardsKnown: flashcards.knownCount,
        }),
        battles: shown("battles", record),
        coins: shown("coins", earned.coins),
      };
    },

    privacy: async (userId: string) => (await showcases.settings(userId)).privacy,
    savePrivacy: (userId: string, privacy: Privacy) => showcases.savePrivacy(userId, privacy),

    async savePins(userId: string, pins: AchievementKey[]): Promise<void> {
      const unlocked = await rewards.unlocked(userId);
      if (!pins.every((key) => unlocked.has(key))) {
        throw new AppError("bad_request", "You can only pin achievements you have unlocked.");
      }
      await showcases.savePins(userId, pins);
    },
  };
}

export type ShowcaseService = ReturnType<typeof createShowcaseService>;
