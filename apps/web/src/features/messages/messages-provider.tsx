import { useLocation } from "@tanstack/react-router";
import { type ReactNode, useMemo, useState } from "react";
import { Modal } from "@/components/modal";
import { MessageContext } from "@/features/friends";
import { Chat } from "./chat";

/** Lets the pages inside open the messages with a friend, in a window over the page the student is on. */
export function MessagesProvider({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const [username, setUsername] = useState<string | null>(null);
  const [page, setPage] = useState(pathname);
  if (page !== pathname) {
    setPage(pathname);
    setUsername(null);
  }
  // Still shown while the window fades out.
  const [shown, setShown] = useState(username);
  if (username && username !== shown) setShown(username);
  const to = useMemo(() => shown !== null && { username: shown }, [shown]);
  return (
    <MessageContext value={setUsername}>
      {children}
      <Modal title="Messages" open={username !== null} onClose={() => setUsername(null)}>
        <div className="-m-4 h-[min(38rem,80dvh)] sm:-m-5">{to && <Chat key={to.username} to={to} />}</div>
      </Modal>
    </MessageContext>
  );
}
