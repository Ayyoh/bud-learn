import { NO_PICTURES, PLAIN_LOOK } from "@budlearn/contracts";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** What the student owns and wears. Changes only in the shop. */
export const wardrobeQuery = queryOptions({
  queryKey: ["wardrobe"],
  queryFn: ({ signal }) => api.getWardrobe(signal),
  staleTime: 60_000,
});

/** The pictures the student put up themselves. */
export const picturesQuery = queryOptions({
  queryKey: ["pictures"],
  queryFn: ({ signal }) => api.getPictures(signal),
  staleTime: 60_000,
});

/** What the student wears, plain until that is known. */
export const useLook = () => useQuery(wardrobeQuery).data?.look ?? PLAIN_LOOK;
export const usePictures = () => useQuery(picturesQuery).data ?? NO_PICTURES;
