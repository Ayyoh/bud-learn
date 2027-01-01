import { MESSAGE_MAX_LENGTH } from "@budlearn/contracts";
import { MessageBox } from "@/components/message-box";

interface ComposerProps {
  busy: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

export const Composer = ({ placeholder = "Ask about anything you're learning", ...props }: ComposerProps) => (
  <MessageBox label="Message your tutor" maxLength={MESSAGE_MAX_LENGTH} placeholder={placeholder} {...props} />
);
