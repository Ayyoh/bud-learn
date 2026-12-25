import type { Origin, Subject } from "@budlearn/contracts";
import type { Embedder } from "../../ai/embedder.ts";
import type { DocumentRepository, Passage } from "../documents/repository.ts";
import type { ProfileRepository } from "../profile/repository.ts";
import type { SubjectRepository } from "../subjects/repository.ts";
import type { StudyJob } from "./repository.ts";

// Groq's free plan allows 8,000 tokens a minute, shared by what is sent and what comes back.
const MAX_PASSAGES = 11;
const MAX_TOPICS_LISTED = 30;

/** A problem whose message is written for the student. */
export class StudyMaterialError extends Error {}

export interface Material {
  /** Everything the model should know, ready to put in a prompt. */
  prompt: string;
  coverage: string | null;
  /** The passage behind a number the model gave, if there is one. */
  originOf: (passageNumber: number) => Origin;
}

/** Evenly spread, so a long document isn't judged by its first pages. */
export function spread<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return items;
  return Array.from({ length: limit }, (_, index) => items[Math.floor((index * items.length) / limit)] as T);
}

interface MaterialDependencies {
  documents: DocumentRepository;
  subjects: SubjectRepository;
  profiles: ProfileRepository;
  embedder: Embedder;
}

export function createMaterialReader({ documents, subjects, profiles, embedder }: MaterialDependencies) {
  async function readPassages(job: StudyJob, documentId: string): Promise<{ passages: Passage[]; coverage: string | null }> {
    const document = await documents.find(job.userId, documentId);
    if (document?.status !== "ready") throw new StudyMaterialError("The document this was made from is gone.");
    const chunks = await documents.chunks(documentId);
    const all = chunks.map((chunk) => ({ ...chunk, documentId, documentName: document.name }));
    if (all.length <= MAX_PASSAGES) return { passages: all, coverage: null };
    if (job.focus) {
      const embedding = await embedder.embedQuery(job.focus);
      return {
        passages: await documents.search(job.userId, embedding, { documentId, limit: MAX_PASSAGES }),
        coverage: "This document is long, so this uses the parts closest to your focus.",
      };
    }
    return {
      passages: spread(all, MAX_PASSAGES),
      coverage: "This document is long, so this uses parts from across it. Add a focus to go deeper into one area.",
    };
  }

  const describeSource = (job: StudyJob, list: Subject[]) => {
    const { source } = job;
    if (source.kind === "custom") return `Write about: ${JSON.stringify(source.text)}`;
    if (source.kind !== "topic") return null;
    for (const { name, topics } of list) {
      const topic = topics.find(({ id }) => id === source.topicId);
      if (topic) return `Write about the topic: ${JSON.stringify(`${name} > ${topic.name}`)}`;
    }
    throw new StudyMaterialError("The topic this was made from is gone.");
  };

  return async function readMaterial(job: StudyJob): Promise<Material> {
    const [profile, list] = await Promise.all([profiles.get(job.userId), subjects.list(job.userId)]);
    const { passages, coverage } =
      job.source.kind === "document"
        ? await readPassages(job, job.source.documentId)
        : { passages: [] as Passage[], coverage: null };
    const existing = list
      .flatMap(({ name, topics }) => topics.map((topic) => `${name} > ${topic.name}`))
      .slice(0, MAX_TOPICS_LISTED);

    const sections = [
      describeSource(job, list),
      job.focus && `Focus only on: ${JSON.stringify(job.focus)}`,
      profile.level && `The student's level: ${profile.level}`,
      `The student's existing topics, to reuse for "subject" and "topic" when one fits:\n${existing.join("\n") || "(none yet)"}`,
      passages.length > 0 &&
        `Passages from the student's document:\n${JSON.stringify(
          passages.map(({ content }, index) => ({ number: index + 1, text: content })),
        )}`,
    ];
    return {
      prompt: sections.filter(Boolean).join("\n\n"),
      coverage,
      originOf: (number) => {
        const passage = passages[number - 1];
        if (!passage) return null;
        const { documentId, documentName, page, content } = passage;
        return { documentId, documentName, page, excerpt: content };
      },
    };
  };
}

export type MaterialReader = ReturnType<typeof createMaterialReader>;
