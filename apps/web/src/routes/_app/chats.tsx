import { createFileRoute } from "@tanstack/react-router";
import { ChatsPage } from "@/features/tutor";

export const Route = createFileRoute("/_app/chats")({ component: ChatsPage });
