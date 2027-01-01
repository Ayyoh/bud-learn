import { useQuery } from "@tanstack/react-query";
import { LoadError, Loading } from "@/components/query-state";
import { friendsQuery } from "./queries";
import { UsernameForm } from "./username-form";

/** The username on the settings page. */
export function UsernameSettings() {
  const { data, isError, refetch } = useQuery(friendsQuery);
  if (data) return <UsernameForm current={data.username} />;
  if (isError) return <LoadError message="Couldn't load your username." onRetry={() => void refetch()} />;
  return <Loading label="Loading…" />;
}
