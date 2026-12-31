import { describeAiError } from "../../ai/errors.ts";
import type { Embedder } from "../../ai/embedder.ts";
import type { ConfiguredModel } from "../../ai/models.ts";
import type { Transaction } from "../../infra/db/client.ts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import type { NotificationService } from "../notifications/index.ts";
import { chunkDocument } from "./chunk.ts";
import { extractDocument, UnreadableDocumentError } from "./extract.ts";
import { writeGuide } from "./guide.ts";
import type { ImageReader } from "./image.ts";
import type { DocumentRepository, Job } from "./repository.ts";
import { storageKey } from "./service.ts";

/** Longer than any single step, so a claim only runs out if the worker died. */
const CLAIM_MS = 5 * 60 * 1000;
const RETRY_DELAY_MS = 15_000;
const MAX_ATTEMPTS = 3;
const EMBED_BATCH = 8;

interface ProcessorDependencies {
  documents: DocumentRepository;
  storage: FileStorage;
  embedder: Embedder;
  summaryModel: ConfiguredModel;
  readImage: ImageReader;
  notifications: NotificationService;
}

export function createDocumentProcessor(dependencies: ProcessorDependencies) {
  const { documents, storage, embedder, summaryModel, readImage, notifications } = dependencies;

  /** The student may be anywhere by now, so they are told. */
  const tell = ({ kind, documentId }: Job, failed: boolean) => (tx: Transaction, { userId, name }: { userId: string; name: string }) =>
    notifications.finished(tx, { userId, work: kind === "index" ? "document" : "guide", targetId: documentId, detail: name, failed });
  const fail = (job: Job, message: string) => documents.failJob(job, message, tell(job, true));

  async function index(job: Job) {
    const document = await documents.findForJob(job.documentId);
    if (!document) return;
    const content = await storage.get(storageKey(document.userId, job.documentId));
    if (!content) throw new UnreadableDocumentError("The uploaded file is missing. Upload it again.");

    const { pages, pageCount } = await extractDocument(document.format, content, readImage);
    const chunks = chunkDocument(pages);
    const indexed: ((typeof chunks)[number] & { embedding: number[] })[] = [];
    for (let start = 0; start < chunks.length; start += EMBED_BATCH) {
      const batch = chunks.slice(start, start + EMBED_BATCH);
      const embeddings = await embedder.embedPassages(batch.map(({ content }) => content));
      batch.forEach((chunk, position) => {
        const embedding = embeddings[position];
        if (!embedding) throw new Error("The embedding model skipped a passage.");
        indexed.push({ ...chunk, embedding });
      });
      await documents.extendClaim(job, CLAIM_MS);
    }
    await documents.saveIndex(job, pageCount, indexed, tell(job, false));
  }

  async function guide(job: Job) {
    const chunks = await documents.chunks(job.documentId);
    const { guide, coverage } = await writeGuide(summaryModel, chunks, () => documents.extendClaim(job, CLAIM_MS));
    await documents.saveGuide(job, guide, coverage, tell(job, false));
  }

  const giveUpMessage = (job: Job, error: unknown) =>
    describeAiError(
      error,
      job.kind === "guide"
        ? "The study guide couldn't be written. Try again."
        : "Something went wrong while reading this document. Delete it and upload it again.",
    );

  return {
    /** Does one waiting job. Returns false when there is nothing to do. */
    async runNext(): Promise<boolean> {
      const job = await documents.claimJob(CLAIM_MS);
      if (!job) return false;
      // Reaching this means earlier attempts died without reporting, such as by running out of memory.
      if (job.attempts > MAX_ATTEMPTS) {
        await fail(job, giveUpMessage(job, null));
        return true;
      }
      try {
        await (job.kind === "index" ? index(job) : guide(job));
      } catch (error) {
        if (error instanceof UnreadableDocumentError) {
          await fail(job, error.message);
          return true;
        }
        console.error(`Document ${job.kind} job failed (attempt ${job.attempts}):`, error);
        // Guides already retry each request; doing it all again would waste the free quota.
        if (job.kind === "guide" || job.attempts === MAX_ATTEMPTS) {
          await fail(job, giveUpMessage(job, error));
        } else {
          await documents.extendClaim(job, RETRY_DELAY_MS);
        }
      }
      return true;
    },
  };
}

export type DocumentProcessor = ReturnType<typeof createDocumentProcessor>;
