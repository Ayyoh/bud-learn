import { normalizeCitations, type SetKind, type Share, type SharedSet, type ShareItem, splitCitations } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database, Transaction } from "../../infra/db/client.ts";
import type { FriendService } from "../friends/index.ts";
import type { MessageService } from "../messages/index.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { PeopleService } from "../people/index.ts";
import type { QuizzesFeature } from "../quizzes/index.ts";
import type { RewardService } from "../rewards/index.ts";
import type { StudyService } from "../study/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import type { TutorFeature } from "../tutor/index.ts";
import type { SharingRepository } from "./repository.ts";

/** Copies what is inside a quiz or deck into another one. */
type CopyContents = (tx: Transaction, fromId: string, toId: string) => Promise<void>;

interface SharingDependencies {
  db: Pick<Database, "transaction">;
  shared: SharingRepository;
  friends: FriendService;
  messages: MessageService;
  people: PeopleService;
  notifications: NotificationService;
  study: StudyService;
  subjects: SubjectRepository;
  rewards: RewardService;
  findAttempt: QuizzesFeature["repository"]["findAttempt"];
  findAnswer: TutorFeature["findAnswer"];
  copy: Record<SetKind, CopyContents>;
}

interface Added {
  kind: SetKind;
  id: string;
}

const gone = () => notFound("This isn't shared with you anymore.");

export function createSharingService({
  db,
  shared,
  friends,
  messages,
  people,
  notifications,
  study,
  subjects,
  rewards,
  findAttempt,
  findAnswer,
  copy,
}: SharingDependencies) {
  /** What a message about it holds. Fails for what isn't the student's own. */
  async function contentOf(userId: string, item: ShareItem): Promise<Omit<Parameters<MessageService["post"]>[3], "id">> {
    switch (item.type) {
      case "quiz":
      case "deck": {
        const title = await shared.titleOf(userId, item.type, item.id);
        if (!title) throw notFound();
        return { set: { id: item.id, kind: item.type, title, score: null } };
      }
      case "group_quiz": {
        const title = await shared.titleOf(userId, "quiz", item.id);
        if (!title) throw notFound();
        return { set: { id: item.id, kind: "quiz", title, score: null, isGroupQuiz: true } };
      }
      case "result": {
        const attempt = await findAttempt(userId, item.attemptId);
        if (!attempt) throw notFound();
        return { set: { id: attempt.quiz.id, kind: "quiz", title: attempt.quiz.title, score: attempt.score } };
      }
      case "answer": {
        const answer = await findAnswer(userId, item.messageId);
        if (!answer) throw notFound("Wait until the answer is finished.");
        // The numbers point to the student's own documents, which stay theirs.
        const parts = splitCitations(normalizeCitations(answer.text));
        const text = parts.flatMap((part, index) => (typeof part !== "string" ? [] : index < parts.length - 1 ? part.trimEnd() : part)).join("");
        return { extra: { type: "answer", question: answer.question, text } };
      }
      case "achievement": {
        if (!(await rewards.unlocked(userId)).has(item.key)) throw new AppError("bad_request", "You haven't unlocked this yet.");
        return { extra: { type: "achievement", key: item.key } };
      }
    }
  }

  /** Copies a quiz or deck for the student. `onCopy` is part of it, so both happen or neither does. */
  async function copyOf(
    userId: string,
    { set, topicName, subjectName, fromId }: NonNullable<Awaited<ReturnType<SharingRepository["find"]>>>,
    onCopy: (tx: Transaction, copyId: string) => Promise<void>,
  ): Promise<Added> {
    const from = (await people.find([fromId])).get(fromId);
    if (!from) throw gone();
    const topicId = subjectName && topicName ? await subjects.findOrCreateTopic(userId, subjectName, topicName) : null;
    const copied = await study.addCopy(userId, set, { topicId, from: from.name }, async (tx, copyId) => {
      await onCopy(tx, copyId);
      await copy[set.kind](tx, set.id, copyId);
    });
    return { kind: set.kind, id: copied.id };
  }

  return {
    /** What friends sent. Nothing from people who are no longer friends. */
    async list(userId: string): Promise<SharedSet[]> {
      const friendIds = await friends.friendIds(userId);
      const rows = await people.withPeople((await shared.list(userId)).filter(({ personId }) => friendIds.has(personId)));
      return rows.map(({ id, kind, title, size, person, createdAt }) => ({
        id,
        kind,
        title,
        size,
        from: person,
        sharedAt: createdAt.toISOString(),
      }));
    },

    /** Sends something of the student's own to a friend or a group. What it says is looked up here, never taken from them. */
    async share(userId: string, { to: target, item }: Share): Promise<void> {
      const content = await contentOf(userId, item);
      const to = await messages.destination(userId, target);
      const { set } = content;
      if (set?.isGroupQuiz && !("groupId" in to)) throw new AppError("bad_request", "Only a group can take a quiz together.");
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        if (set && "toId" in to) {
          const isNew = await shared.add(tx, { userId: to.toId, fromId: userId, setId: set.id });
          if (isNew) await notifications.add(tx, { userId: to.toId, actorId: userId, kind: "set_shared", detail: set.title });
          // It is waiting for them already, so there is nothing to say again, except for a result.
          else if (set.score === null) return;
        }
        await messages.post(tx, userId, to, { ...content, id });
        // Whoever starts it takes it too, with the quiz they have.
        if (set?.isGroupQuiz) await messages.startQuiz(tx, id, userId, set.id);
      });
    },

    /** Gives the student a copy of their own, filed under the same subject and topic. Their results stay theirs. */
    async add(userId: string, id: string): Promise<Added> {
      const found = await shared.find(userId, id);
      if (!found || !(await friends.friendIds(userId)).has(found.fromId)) throw gone();
      return copyOf(userId, found, async (tx) => {
        // Taken off the list in the same step, so pressing twice can't add it twice.
        if (!(await shared.remove(userId, id, tx))) throw gone();
        await messages.setAdded(tx, userId, found.set.id);
      });
    },

    /** The same from a message in a group, where everyone can take a copy. */
    async addFromMessage(userId: string, messageId: string): Promise<Added> {
      const { groupId, setId, isGroupQuiz, userId: fromId } = await messages.reach(userId, messageId);
      const found = groupId && setId && fromId !== userId ? await shared.findSet(setId) : null;
      if (!found) throw gone();
      return copyOf(userId, { ...found, fromId }, async (tx, copyId) => {
        // What they get in it counts for the group.
        if (isGroupQuiz && !(await messages.startQuiz(tx, messageId, userId, copyId))) throw new AppError("conflict", "You started this quiz already.");
        if (!isGroupQuiz && !(await messages.addCopy(tx, messageId, userId))) throw new AppError("conflict", "You added this already.");
      });
    },

    async dismiss(userId: string, id: string): Promise<void> {
      if (!(await shared.remove(userId, id))) throw gone();
    },
  };
}

export type SharingService = ReturnType<typeof createSharingService>;
