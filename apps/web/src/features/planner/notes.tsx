import { type Note, noteInputSchema } from "@budlearn/contracts";
import { Bell, Pencil, Plus, Trash2 } from "lucide-react";
import { type ComponentProps, type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useCalendarChange } from "./queries";

/** The sticky notes on one day. Those with a time are reminders. */
export function Notes({ day, notes }: { day: string; notes: Note[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const remove = useCalendarChange(api.deleteNote);
  const close = () => setEditing(null);
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Notes and reminders</h3>
        {editing !== "new" && (
          <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            Add note
          </Button>
        )}
      </div>
      {editing === "new" && <NoteForm key={day} day={day} onClose={close} />}
      {notes.length > 0 && (
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 md:grid-cols-3 wide:grid-cols-2">
          {notes.map((note) =>
            editing === note.id ? (
              <li key={note.id} className="sm:col-span-full">
                <NoteForm day={note.date} note={note} onClose={close} />
              </li>
            ) : (
              <li
                key={note.id}
                className="flex min-h-28 flex-col rounded-xs bg-yellow-200 p-3 text-black shadow-md odd:-rotate-1 even:rotate-1"
              >
                <p className="flex-1 text-sm wrap-anywhere whitespace-pre-wrap">{note.text}</p>
                <div className="mt-2 flex items-center">
                  {note.time && (
                    <span className="mr-auto flex items-center gap-1 text-xs">
                      <Bell aria-hidden className="size-3" />
                      <span className="sr-only">Reminder at </span>
                      {note.time}
                      {note.dismissed && " · done"}
                    </span>
                  )}
                  <span className="ml-auto flex">
                    <NoteButton label={`Edit note: ${note.text}`} onClick={() => setEditing(note.id)}>
                      <Pencil aria-hidden className="size-3.5" />
                    </NoteButton>
                    <NoteButton label={`Delete note: ${note.text}`} disabled={remove.isPending} onClick={() => remove.mutate(note.id)}>
                      <Trash2 aria-hidden className="size-3.5" />
                    </NoteButton>
                  </span>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      {remove.isError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't delete that note. Try again.
        </p>
      )}
    </section>
  );
}

function NoteButton({ label, ...props }: { label: string } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-7 place-items-center rounded outline-none hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-black/50"
      {...props}
    />
  );
}

function NoteForm({ day, note, onClose }: { day: string; note?: Note; onClose: () => void }) {
  const [text, setText] = useState(note?.text ?? "");
  const [time, setTime] = useState(note?.time ?? "");
  const [invalid, setInvalid] = useState<string>();
  const save = useCalendarChange(note ? api.editNote.bind(null, note.id) : api.createNote);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = noteInputSchema.safeParse({ date: day, text, time: time || null });
    setInvalid(parsed.error?.issues[0]?.message);
    if (parsed.success) save.mutate(parsed.data, { onSuccess: onClose });
  }
  return (
    <form noValidate aria-label={note ? "Edit note" : "New note"} onSubmit={handleSubmit} className="space-y-4 rounded-xl border bg-card p-4">
      <div className="space-y-2">
        <Label htmlFor="note-text">Note</Label>
        <Textarea id="note-text" autoFocus value={text} maxLength={500} onChange={(event) => setText(event.target.value)} />
      </div>
      <div className="max-w-52">
        <FormField
          label="Remind me at (optional)"
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
        />
      </div>
      {(invalid || save.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalid ?? save.error?.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save note"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
