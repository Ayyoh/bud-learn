import type { NewStudySet, StudySource } from "@budlearn/contracts";
import type { DocumentRepository } from "../documents/repository.ts";
import type { SubjectRepository } from "../subjects/repository.ts";
import type { NewSet, StudyRepository, Transaction } from "./repository.ts";

export const SETS_PER_STUDENT = 100;
export const SETS_AT_ONCE = 3;

interface StudyDependencies {
  sets: StudyRepository;
  documents: DocumentRepository;
  subjects: SubjectRepository;
}

export type CreateResult = { id: string } | { problem: "not-found" | "too-many" | "busy" };

type AiSet = Omit<NewSet, "title" | "topicId" | "source"> & { source: StudySource };
type OwnSet = Omit<NewSet, "source" | "focus" | "topicId"> & { topicId: string | null };

const LIMITS = { kept: SETS_PER_STUDENT, processing: SETS_AT_ONCE };

export function createStudyService({ sets, documents, subjects }: StudyDependencies) {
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
    async create(userId: string, set: AiSet): Promise<CreateResult> {
      const title = await titleFor(userId, set);
      if (!title) return { problem: "not-found" };
      const id = await sets.create(userId, { ...set, title }, LIMITS);
      if (id) return { id };
      return { problem: (await sets.countProcessing(userId)) >= SETS_AT_ONCE ? "busy" : "too-many" };
    },

    /** Saves a quiz or deck the student wrote, ready to use. */
    async createOwn(
      userId: string,
      set: OwnSet,
      saveContents: (tx: Transaction, id: string) => Promise<void>,
    ): Promise<CreateResult> {
      if (set.topicId && !(await subjects.ownsTopic(userId, set.topicId))) return { problem: "not-found" };
      const id = await sets.create(userId, { ...set, source: { kind: "own" }, focus: "" }, LIMITS, saveContents);
      return id ? { id } : { problem: "too-many" };
    },
  };
}

export type StudyService = ReturnType<typeof createStudyService>;
