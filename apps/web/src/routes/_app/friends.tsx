import { createFileRoute } from "@tanstack/react-router";
import { FriendsPage } from "@/features/friends";
import { SharedSets } from "@/features/sharing";

export const Route = createFileRoute("/_app/friends")({ component: () => <FriendsPage shared={<SharedSets />} /> });
