import { type AchievementKey, ACTIVITY_WEEKS, addDays, type Audience, mondayOf, type Privacy, type ProfileCard, type Rewards, type Visit, type WeeklyRanking } from "@budlearn/contracts";
import { dayIn } from "../../core/days.ts";
import { AppError, notFound } from "../../core/errors.ts";
import type { BattleService } from "../battles/index.ts";
import type { FriendService } from "../friends/index.ts";
import type { GroupService } from "../groups/index.ts";
import type { PeopleService } from "../people/index.ts";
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
  people: PeopleService;
  friends: FriendService;
  groups: GroupService;
}

/** Whether someone who looks as `viewer` may see what is shared with `audience`. */
const maySee = (viewer: Audience, audience: Audience) =>
  viewer === "me" || audience === "everyone" || (viewer === "friends" && audience === "friends");

/** Rivals on a profile. */
const RIVALS_SHOWN = 20;

export function createShowcaseService(dependencies: ShowcaseDependencies) {
  const { showcases, rewards, shop, battles, pictures, progress, statistics, people, friends, groups } = dependencies;
  /**
   * The friends a student has battled, as `visitorId` may see them: null for a visitor who isn't anyone in particular. A
   * friend is left out when they keep their battles to themselves or have a block with the visitor. One who doesn't want to be
   * come across is only there for their own friends.
   */
  async function rivals(ownerId: string, visitorId: string | null): Promise<NonNullable<ProfileCard["rivals"]>> {
    const rows = await people.withPeople(await battles.against(ownerId, [...(await friends.friendIds(ownerId))], RIVALS_SHOWN));
    const ids = rows.map(({ personId }) => personId);
    const none = new Set<string>();
    const [privacies, listed, close, apart] = await Promise.all([
      showcases.privacies(ids),
      people.listed(ids),
      visitorId ? friends.friendIds(visitorId) : none,
      visitorId ? friends.apart(visitorId) : none,
    ]);
    const isShown = (id: string) =>
      visitorId === ownerId ||
      visitorId === id ||
      (!apart.has(id) && privacies.get(id)?.battles !== "me" && (listed.has(id) || close.has(id)));
    return rows
      .filter(({ personId }) => isShown(personId))
      .map(({ personId, person, wins, losses, draws }) => ({ ...person, wins, losses, draws, isMe: personId === visitorId }));
  }

  /**
   * A student's profile for someone who is them, a friend or anyone else. Hidden parts are left out here rather than on
   * the page, so nobody can find them in what is sent.
   */
  async function card(
    ownerId: string,
    { viewer, visitorId }: { viewer: Audience; visitorId: string | null },
    earned: Rewards,
    timeZone: string,
    now = new Date(),
  ): Promise<ProfileCard> {
    const since = addDays(dayIn(timeZone)(now), -7 * ACTIVITY_WEEKS);
    const [owner, username, { privacy, pins }, look, ownPictures, days, subjects, counts, record] = await Promise.all([
      showcases.owner(ownerId),
      people.username(ownerId),
      showcases.settings(ownerId),
      shop.look(ownerId),
      pictures.list(ownerId),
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
      username,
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
      rivals: maySee(viewer, privacy.battles) ? await rivals(ownerId, visitorId) : null,
      coins: shown("coins", earned.coins),
    };
  }

  /**
   * The student and these others by the XP of this week. Since it tells who studied as well as how much, those who hide
   * either from the student aren't in it.
   */
  async function ranking(userId: string, otherIds: string[], timeZone: string, now: Date): Promise<WeeklyRanking> {
    const monday = mondayOf(dayIn(timeZone)(now));
    const [privacies, friendIds] = await Promise.all([showcases.privacies(otherIds), friends.friendIds(userId)]);
    const shown = otherIds.filter((id) => {
      const privacy = privacies.get(id);
      const viewer = friendIds.has(id) ? "friends" : "everyone";
      return privacy && maySee(viewer, privacy.level) && maySee(viewer, privacy.streak);
    });
    const ids = [userId, ...shown];
    const [rows, earned] = await Promise.all([
      people.withPeople(ids.map((personId) => ({ personId }))),
      rewards.earnedBetween(ids, monday, addDays(monday, 6)),
    ]);
    const xpOf = (id: string) => earned.get(id) ?? 0;
    return rows
      .map(({ personId, person }) => ({
        ...person,
        xp: xpOf(personId),
        place: 1 + rows.filter((other) => xpOf(other.personId) > xpOf(personId)).length,
        isMe: personId === userId,
      }))
      .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
  }

  return {
    /** The student's own profile, as a kind of visitor would see it. */
    preview: async (userId: string, viewer: Audience, timeZone: string) =>
      card(userId, { viewer, visitorId: viewer === "me" ? userId : null }, await rewards.find(userId, timeZone), timeZone),

    /** Someone else's profile, as far as they let this student see it. */
    async visit(userId: string, username: string, timeZone: string): Promise<Visit> {
      const ownerId = await friends.find(userId, username);
      const relation = await friends.relation(userId, ownerId);
      const viewer = relation === "self" ? "me" : relation === "friends" ? "friends" : "everyone";
      return {
        relation,
        canAsk: relation === "none" && (await friends.canAsk(userId, ownerId)),
        card: await card(ownerId, { viewer, visitorId: userId }, await rewards.peek(ownerId, timeZone), timeZone),
      };
    },

    weeklyRanking: async (userId: string, timeZone: string, now = new Date()) =>
      ranking(userId, [...(await friends.friendIds(userId))], timeZone, now),

    /** The same for everyone in a study group. */
    async groupRanking(userId: string, groupId: string, timeZone: string, now = new Date()): Promise<WeeklyRanking> {
      await groups.membership(userId, groupId);
      const [members, apart] = await Promise.all([groups.members(groupId), friends.apart(userId)]);
      const others = members.map(({ personId }) => personId).filter((id) => id !== userId && !apart.has(id));
      return ranking(userId, others, timeZone, now);
    },

    /** Those among these students who let at least their friends see both their XP and when they study. */
    async showsXp(userIds: string[]): Promise<string[]> {
      const privacies = await showcases.privacies(userIds);
      return userIds.filter((id) => {
        const privacy = privacies.get(id);
        return privacy && maySee("friends", privacy.level) && maySee("friends", privacy.streak);
      });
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
