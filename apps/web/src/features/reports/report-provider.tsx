import { REPORT_NOTE_MAX, type ReportReason, reportReasons } from "@budlearn/contracts";
import { useMutation } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Choices } from "@/components/choices";
import { Modal } from "@/components/modal";
import { TextAreaField } from "@/components/text-area-field";
import { Button } from "@/components/ui/button";
import { ReportContext, useFriendChange } from "@/features/friends";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { reasonLabels } from "./queries";

interface About {
  username: string;
  name: string;
  messageId?: string;
}

/** Lets the pages inside report someone or a message, in a window over the page the student is on. */
export function ReportProvider({ children }: { children: ReactNode }) {
  const [about, setAbout] = useState<About | null>(null);
  // Still shown while the window fades out.
  const [shown, setShown] = useState(about);
  if (about && about !== shown) setShown(about);
  const close = () => setAbout(null);
  return (
    <ReportContext value={setAbout}>
      {children}
      <Modal title={shown?.messageId ? "Report this message" : `Report ${shown?.name ?? ""}`} open={about !== null} onClose={close}>
        {shown && <ReportForm key={`${shown.username} ${shown.messageId}`} about={shown} onClose={close} />}
      </Modal>
    </ReportContext>
  );
}

function ReportForm({ about: { username, name, messageId }, onClose }: { about: About; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: (chosen: ReportReason) => api.sendReport({ username, messageId: messageId ?? null, reason: chosen, note }),
  });
  const block = useFriendChange(api.blockPerson);
  if (send.isSuccess) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheck aria-hidden className="size-8" />
        <p className="font-medium">Thanks for telling us</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          A moderator will look at it. {name} isn't told.
          {block.isSuccess ? ` You blocked ${name}, so they can't reach you anymore.` : " If you don't want to hear from them, you can block them too."}
        </p>
        <div className="mt-2 flex gap-2">
          {!block.isSuccess && (
            <Button variant="outline" disabled={block.isPending} onClick={() => block.mutate(username)}>
              Block {name}
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </div>
        {block.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(block.error, "Couldn't block them. Try again.")}
          </p>
        )}
      </div>
    );
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (reason) send.mutate(reason);
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <Choices
        legend="What's wrong?"
        name="reason"
        options={reportReasons.map((value) => ({ value, label: reasonLabels[value] }))}
        selected={reason ? [reason] : []}
        onChange={([chosen]) => setReason(chosen ?? null)}
      />
      <TextAreaField label="Anything else we should know? (optional)" rows={3} maxLength={REPORT_NOTE_MAX} value={note} onChange={(event) => setNote(event.target.value)} />
      <p className="text-sm text-muted-foreground">
        {messageId ? "A moderator sees this message, but not the rest of your chat." : "A moderator sees who you are and who this is about."}
      </p>
      {send.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(send.error, "Couldn't send your report. Try again.")}
        </p>
      )}
      <Button type="submit" disabled={!reason || send.isPending}>
        {send.isPending ? "Sending…" : "Send report"}
      </Button>
    </form>
  );
}
