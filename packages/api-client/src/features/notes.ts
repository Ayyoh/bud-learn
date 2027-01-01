import { noteListSchema, type NoteInput } from "@budlearn/contracts";
import { type Http, noContent } from "../http.ts";

export const notes = ({ request }: Http) => ({
  /** Reminders not dismissed yet, including ones still to come. */
  listReminders: (signal?: AbortSignal) => request("/api/reminders", noteListSchema, { signal }),
  createNote: (note: NoteInput) => request("/api/notes", noContent, { method: "POST", body: note }),
  editNote: (id: string, note: NoteInput) => request(`/api/notes/${id}`, noContent, { method: "PUT", body: note }),
  dismissReminder: (id: string) => request(`/api/notes/${id}/dismiss`, noContent, { method: "POST" }),
  deleteNote: (id: string) => request(`/api/notes/${id}`, noContent, { method: "DELETE" }),
});
