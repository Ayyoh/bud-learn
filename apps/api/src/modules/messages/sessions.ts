import { type JoinSession, type NoteInput, type PlanSession, SESSION_MAX_DAYS_AHEAD, SESSION_REMINDER_MINUTES } from "@budlearn/contracts";
import { dayIn, timeIn } from "../../core/days.ts";
import { AppError } from "../../core/errors.ts";
import type { Database } from "../../infra/db/client.ts";
import type { GroupService } from "../groups/index.ts";
import type { MessageRepository } from "./repository.ts";
import type { MessageService } from "./service.ts";

interface SessionDependencies {
  db: Pick<Database, "transaction">;
  messages: MessageRepository;
  chats: MessageService;
  groups: GroupService;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Times to study together. Each one is a message in its group, and a reminder in the planner of everyone who comes. */
export function createSessionService({ db, messages, chats, groups }: SessionDependencies) {
  /** At the time it is where the student is. */
  function reminderOf(session: { title: string; startsAt: Date }, groupName: string, timeZone: string): NoteInput {
    const at = new Date(session.startsAt.getTime() - SESSION_REMINDER_MINUTES * MINUTE);
    const [day, time] = [dayIn(timeZone), timeIn(timeZone)];
    return { date: day(at), time: time(at), text: `Study session at ${time(session.startsAt)}: ${session.title} (${groupName})` };
  }

  return {
    /** Whoever plans it comes too. */
    async plan(userId: string, groupId: string, { id, title, minutes, timeZone, ...session }: PlanSession): Promise<void> {
      const { name } = await groups.membership(userId, groupId);
      const startsAt = new Date(session.startsAt);
      const ahead = startsAt.getTime() - Date.now();
      if (ahead <= 0) throw new AppError("bad_request", "Choose a time that is still to come.");
      if (ahead > SESSION_MAX_DAYS_AHEAD * DAY) throw new AppError("bad_request", `Choose a day in the next ${SESSION_MAX_DAYS_AHEAD} days.`);
      await db.transaction(async (tx) => {
        const isNew = await chats.post(tx, userId, { groupId }, { id, text: title, session: { startsAt, minutes } });
        if (isNew) await messages.joinSession(tx, id, userId, reminderOf({ title, startsAt }, name, timeZone));
      });
    },

    async join(userId: string, id: string, { coming, timeZone }: JoinSession): Promise<void> {
      const { groupId, sessionStart, sessionMinutes, text } = await chats.reach(userId, id);
      if (!groupId || !sessionStart) throw new AppError("conflict", "This isn't a study session.");
      if (sessionStart.getTime() + (sessionMinutes ?? 0) * MINUTE <= Date.now()) throw new AppError("conflict", "This session is over.");
      const { name } = await groups.membership(userId, groupId);
      await db.transaction((tx) =>
        coming ? messages.joinSession(tx, id, userId, reminderOf({ title: text, startsAt: sessionStart }, name, timeZone)) : messages.leaveSession(tx, id, userId),
      );
    },
  };
}

export type SessionService = ReturnType<typeof createSessionService>;
