import { useSuspenseQuery } from "@tanstack/react-query";
import { currentUserQuery } from "@/features/auth";
import { useLook, usePictures } from "@/features/look";

/** The student as a player. */
export function useMe<Mmr extends number | null>(mmr: Mmr) {
  const { data: user } = useSuspenseQuery(currentUserQuery);
  return { name: user?.name ?? "", look: useLook(), pictures: usePictures(), mmr };
}
