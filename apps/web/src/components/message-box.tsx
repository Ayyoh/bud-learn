import { ArrowUp, Square } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface MessageBoxProps {
  /** Says whom the message is for. */
  label: string;
  placeholder: string;
  maxLength: number;
  /** While an answer is on its way, which `onStop` ends. */
  busy?: boolean;
  onStop?: () => void;
  onSend: (text: string) => void;
  /** What was typed here earlier, and what is typed now, for keeping it when the student leaves. */
  draft?: string;
  onDraft?: (text: string) => void;
  autoFocus?: boolean;
  /** Before the text, such as a button to send something else. */
  children?: ReactNode;
}

/** Where a message is written. Enter sends it, and Shift and Enter start a new line. */
export function MessageBox({ label, placeholder, maxLength, busy = false, onStop, onSend, draft = "", onDraft, autoFocus = false, children }: MessageBoxProps) {
  const [text, setText] = useState(draft);
  const trimmed = text.trim();

  function change(next: string) {
    setText(next);
    onDraft?.(next);
  }
  function send() {
    if (!trimmed || busy) return;
    onSend(trimmed);
    change("");
  }
  function handleKeyDown(event: KeyboardEvent) {
    // isComposing: Enter is confirming a character in an input method, not sending.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="flex items-end gap-2 rounded-xl border border-input bg-card p-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50"
    >
      {children}
      <Textarea
        aria-label={label}
        autoFocus={autoFocus}
        placeholder={placeholder}
        rows={1}
        maxLength={maxLength}
        value={text}
        onChange={(event) => change(event.target.value)}
        onKeyDown={handleKeyDown}
        className="max-h-48 min-h-9 resize-none border-0 bg-transparent px-2 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      {busy ? (
        <Button type="button" size="icon" variant="secondary" aria-label="Stop answering" onClick={onStop}>
          <Square aria-hidden />
        </Button>
      ) : (
        <Button type="submit" size="icon" aria-label="Send" disabled={!trimmed}>
          <ArrowUp aria-hidden />
        </Button>
      )}
    </form>
  );
}
