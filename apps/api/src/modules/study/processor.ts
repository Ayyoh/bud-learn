import { describeAiError } from "../../ai/errors.ts";
import { UnusableOutputError } from "../../ai/structured.ts";
import type { Transaction } from "../../infra/db/client.ts";
import type { NotificationService } from "../notifications/index.ts";
import type { SubjectRepository } from "../subjects/index.ts";
import { type MaterialReader, StudyMaterialError } from "./material.ts";
import type { StudyJob, StudyKind, StudyRepository } from "./repository.ts";
import type { Writer } from "./writer.ts";

/** Longer than writing one set can take, so a claim only runs out if the worker died. */
const CLAIM_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 2;
const NAME_MAX_LENGTH = 80;

interface ProcessorDependencies {
  sets: StudyRepository;
  subjects: SubjectRepository;
  readMaterial: MaterialReader;
  writers: Record<StudyKind, Writer>;
  notifications: NotificationService;
}

const failureMessage = { quiz: "The quiz couldn't be written. Try again.", deck: "The flashcards couldn't be written. Try again." };

export function createStudyProcessor({ sets, subjects, readMaterial, writers, notifications }: ProcessorDependencies) {
  /** The student may be anywhere by now, so they are told. */
  const tell = (tx: Transaction, { id, userId, kind, title }: StudyJob, failed: boolean) =>
    notifications.finished(tx, { userId, work: kind, targetId: id, detail: title, failed });
  const fail = (job: StudyJob, message: string) => sets.fail(job.id, message, (tx) => tell(tx, job, true));

  async function write(job: StudyJob) {
    const material = await readMaterial(job);
    const written = await writers[job.kind](job, material);
    const [subject, topic] = [written.subject, written.topic].map((name) => name.trim().slice(0, NAME_MAX_LENGTH));
    // A chosen topic is kept; anything else is filed where the model says it belongs.
    const topicId =
      job.topicId ?? (subject && topic ? await subjects.findOrCreateTopic(job.userId, subject, topic) : null);
    await sets.finish(job.id, { topicId, coverage: material.coverage }, async (tx) => {
      await written.save(tx);
      await tell(tx, job, false);
    });
  }

  return {
    /** Writes one waiting quiz or deck. Returns false when there is nothing to do. */
    async runNext(): Promise<boolean> {
      const job = await sets.claim(CLAIM_MS);
      if (!job) return false;
      const giveUp = (error: unknown) => fail(job, describeAiError(error, failureMessage[job.kind]));
      // Reaching this means earlier attempts died without reporting.
      if (job.attempts > MAX_ATTEMPTS) {
        await giveUp(null);
        return true;
      }
      try {
        await write(job);
      } catch (error) {
        if (error instanceof StudyMaterialError) {
          await fail(job, error.message);
          return true;
        }
        console.error(`Writing a ${job.kind} failed (attempt ${job.attempts}):`, error instanceof Error ? error.message : error);
        // Provider failures were already retried; doing it all again would waste the free quota.
        if (error instanceof UnusableOutputError && job.attempts < MAX_ATTEMPTS) await sets.release(job.id, 0);
        else await giveUp(error);
      }
      return true;
    },
  };
}

export type StudyProcessor = ReturnType<typeof createStudyProcessor>;
