import { MESSAGE_MAX_LENGTH } from "@budlearn/contracts";
import { ArrowUp, Square } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface ComposerProps {
  busy: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function Composer({ busy, placeholder = "Ask about anything you're learning", onSend, onStop }: ComposerProps) {
  const [text, setText] = useState("");
  const trimmed = text.trim();

  function send() {
    if (!trimmed || busy) return;
    onSend(trimmed);
    setText("");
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
      <Textarea
        aria-label="Message your tutor"
        placeholder={placeholder}
        rows={1}
        maxLength={MESSAGE_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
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
