import type { NewStudySet, StudySource } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Transaction } from "../../infra/db/client.ts";
import type { DocumentRepository } from "../documents/index.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import type { NewSet, StudyJob, StudyKind, StudyRepository } from "./repository.ts";

const SETS_PER_STUDENT = 100;
const SETS_AT_ONCE = 3;

interface StudyDependencies {
  sets: StudyRepository;
  documents: DocumentRepository;
  subjects: SubjectRepository;
  notifications: NotificationService;
}

/** What a student has too many of. */
const plural: Record<StudyKind, string> = { quiz: "quizzes", deck: "flashcard decks" };
const tooMany = (kind: StudyKind) =>
  new AppError("conflict", `You can keep ${SETS_PER_STUDENT} ${plural[kind]}. Delete one first.`);

type AiSet = Omit<NewSet, "title" | "topicId" | "source"> & { source: StudySource };
type OwnSet = Omit<NewSet, "source" | "focus" | "topicId"> & { topicId: string | null };

const LIMITS = { kept: SETS_PER_STUDENT, processing: SETS_AT_ONCE };

export function createStudyService({ sets, documents, subjects, notifications }: StudyDependencies) {
  /** Names the set after what it is about, or returns null when the student has no such document or topic. */
  async function titleFor(userId: string, { source, focus }: NewStudySet): Promise<string | null> {
    let name: string | undefined;
    if (source.kind === "custom") {
      name = source.text;
    } else if (source.kind === "topic") {
      name = (await subjects.list(userId)).flatMap(({ topics }) => topics).find(({ id }) => id === source.topicId)?.name;
    } else {
      const document = await documents.find(userId, source.documentId);
      if (document?.status === "ready") name = document.name.replace(/\.[^.]+$/, "") || document.name;
    }
    if (!name) return null;
    return focus ? `${name}: ${focus}` : name;
  }

  return {
    async create(userId: string, set: AiSet): Promise<{ id: string }> {
      const title = await titleFor(userId, set);
      if (!title) throw notFound();
      const id = await sets.create(userId, { ...set, title }, LIMITS);
      if (id) return { id };
      if ((await sets.countProcessing(userId)) < SETS_AT_ONCE) throw tooMany(set.kind);
      throw new AppError("rate_limited", `${SETS_AT_ONCE} are already being written. Wait for one to finish.`);
    },

    remove: (userId: string, kind: StudyKind, id: string): Promise<boolean> =>
      sets.delete(userId, kind, id, (tx) => notifications.forget(tx, userId, id, kind)),

    /** Has a failed set written again. False when it doesn't exist or hasn't failed. */
    retry: (userId: string, kind: StudyKind, id: string): Promise<boolean> =>
      sets.retry(userId, kind, id, (tx) => notifications.forget(tx, userId, id, kind)),

    /** Saves a quiz or deck the student wrote, ready to use. */
    async createOwn(
      userId: string,
      set: OwnSet,
      saveContents: (tx: Transaction, id: string) => Promise<void>,
    ): Promise<{ id: string }> {
      if (set.topicId && !(await subjects.ownsTopic(userId, set.topicId))) throw notFound();
      const id = await sets.create(userId, { ...set, source: { kind: "own" }, focus: "" }, LIMITS, saveContents);
      if (!id) throw tooMany(set.kind);
      return { id };
    },

    /** Saves a copy of a friend's quiz or deck. Nothing in it leads back to the friend's documents. */
    async addCopy(
      userId: string,
      { kind, title, count, difficulty, questionTypes }: StudyJob,
      { topicId, from }: { topicId: string | null; from: string },
      saveContents: (tx: Transaction, id: string) => Promise<void>,
    ): Promise<{ id: string }> {
      const copy: NewSet = {
        kind,
        title,
        count,
        topicId,
        focus: "",
        source: { kind: "shared", from },
        ...(difficulty && { difficulty }),
        ...(questionTypes && { questionTypes }),
      };
      const id = await sets.create(userId, copy, LIMITS, saveContents);
      if (!id) throw tooMany(kind);
      return { id };
    },
  };
}

export type StudyService = ReturnType<typeof createStudyService>;
