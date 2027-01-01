import { type Report, REPORTS_PER_DAY, type SendReport } from "@budlearn/contracts";
import { AppError, notFound } from "../../core/errors.ts";
import type { Database } from "../../infra/db/client.ts";
import { lockStudent } from "../../infra/db/locks.ts";
import type { FileStorage } from "../../infra/storage/storage.ts";
import { inWords, type MessageService } from "../messages/index.ts";
import type { PeopleService } from "../people/index.ts";
import { PICTURE_TYPE } from "../pictures/index.ts";
import type { ReportRepository } from "./repository.ts";

interface ReportDependencies {
  db: Pick<Database, "transaction">;
  reports: ReportRepository;
  messages: MessageService;
  people: PeopleService;
  storage: FileStorage;
}

const DAY = 24 * 60 * 60 * 1000;
const REPORTS_SHOWN = 100;

/** Where the copy of a reported picture is kept. */
const storageKey = (id: string) => `reports/${id}`;

export function createReportService({ db, reports, messages, people, storage }: ReportDependencies) {
  /** For everyone else the reports don't exist. */
  async function requireModerator(userId: string): Promise<void> {
    if (!(await reports.isModerator(userId))) throw notFound();
  }

  return {
    async access(userId: string): Promise<{ isModerator: boolean; open: number }> {
      const isModerator = await reports.isModerator(userId);
      return { isModerator, open: isModerator ? await reports.countOpen() : 0 };
    },

    /** Works for people who are blocked too, since a block is often what comes first. */
    async send(userId: string, { username, messageId, reason, note }: SendReport): Promise<void> {
      const aboutId = await people.idOf(username);
      if (!aboutId) throw notFound();
      if (aboutId === userId) throw new AppError("bad_request", "This is your own username.");
      const message = messageId ? await messages.reach(userId, messageId) : null;
      if (message && (message.userId !== aboutId || message.bud)) throw notFound();
      const id = crypto.randomUUID();
      const picture = message?.picture ? await messages.fileOf(message) : null;
      await db.transaction(async (tx) => {
        await lockStudent(tx, userId, "reports");
        if ((await reports.sentSince(tx, userId, new Date(Date.now() - DAY))) >= REPORTS_PER_DAY) {
          throw new AppError("rate_limited", "You sent a lot of reports today. Try again tomorrow.");
        }
        await reports.add(tx, { id, userId, aboutId, reason, note, message: message && inWords(message), hasPicture: picture !== null });
        // A copy, because the sender can take theirs back. Without it the report would show nothing, so they go together.
        if (picture) await storage.put(storageKey(id), picture, PICTURE_TYPE);
      });
    },

    async list(userId: string, done: boolean): Promise<Report[]> {
      await requireModerator(userId);
      const rows = await reports.list(done, REPORTS_SHOWN);
      const found = await people.find([...new Set(rows.flatMap((row) => [row.userId, row.aboutId]))]);
      return rows.flatMap(({ id, userId: fromId, aboutId, reason, note, message, hasPicture, doneAt, createdAt }) => {
        const [from, about] = [found.get(fromId), found.get(aboutId)];
        return from && about ? [{ id, from, about, reason, note, message, picture: hasPicture, done: doneAt !== null, createdAt: createdAt.toISOString() }] : [];
      });
    },

    /** The picture that was reported, as it was then. */
    async picture(userId: string, id: string): Promise<Uint8Array<ArrayBuffer>> {
      await requireModerator(userId);
      const content = await storage.get(storageKey(id));
      if (!content) throw notFound();
      return content;
    },

    async setDone(userId: string, id: string, done: boolean): Promise<void> {
      await requireModerator(userId);
      if (!(await reports.setDone(id, done))) throw notFound();
    },
  };
}

export type ReportService = ReturnType<typeof createReportService>;
