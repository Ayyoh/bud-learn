import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { FileText, SquarePen, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Button } from "@/components/ui/button";
import { PageBud } from "@/features/rewards";
import { api } from "@/lib/api";
import { conversationQuery, conversationsQuery } from "./queries";

export function ChatHeader({ conversationId, disabled }: { conversationId: string; disabled: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: conversation } = useQuery(conversationQuery(conversationId));
  const remove = useMutation({
    mutationFn: () => api.deleteConversation(conversationId),
    onSuccess: async () => {
      await navigate({ to: "/tutor" });
      await queryClient.invalidateQueries({ queryKey: conversationsQuery.queryKey });
    },
  });

  if (!conversation) return null;
  return (
    <header className="mb-8 border-b pb-4">
      <div className="flex items-start gap-1">
        <h1 className="mr-auto pt-1.5 font-medium wrap-anywhere">
          {conversation.title}
          <PageBud small holding="bubble" />
        </h1>
        <Button asChild variant="ghost" size="icon">
          <Link to="/tutor" aria-label="New chat">
            <SquarePen aria-hidden />
          </Link>
        </Button>
        <ConfirmDelete
          title="Delete this chat?"
          description="Its messages will be removed for good. Your subjects and topics stay."
          onConfirm={() => remove.mutate()}
        >
          <Button variant="ghost" size="icon" aria-label="Delete chat" disabled={disabled || remove.isPending}>
            <Trash2 aria-hidden />
          </Button>
        </ConfirmDelete>
      </div>
      {conversation.topic && (
        <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">
          <span className="sr-only">Topic: </span>
          {conversation.topic.name}
        </p>
      )}
      {conversation.document && (
        <Link
          to="/documents/$id"
          params={{ id: conversation.document.id }}
          className="mt-2 inline-flex max-w-full items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <FileText aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{conversation.document.name}</span>
        </Link>
      )}
      {remove.isError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't delete the chat. Try again.
        </p>
      )}
    </header>
  );
}
