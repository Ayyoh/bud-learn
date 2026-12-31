import { type BorderKey, type CurrentUser, MAX_ACCOUNTS } from "@budlearn/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, ChevronsUpDown, Plus, Settings, UserRound } from "lucide-react";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIndicator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, useLook, usePictures } from "@/features/look";
import { showWindow } from "@/lib/windows";
import { accountsQuery, switchAccount } from "./accounts";

interface AccountMenuProps {
  user: CurrentUser;
  /** Lists the accounts in the menu itself, where there is no room for a second one beside it. */
  compact?: boolean;
  onNavigate?: (() => void) | undefined;
}

export function AccountMenu({ user, compact = false, onNavigate }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const { border } = useLook();
  const { avatar: picture } = usePictures();
  const accounts = <Accounts user={user} />;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-accent">
        <Identity {...user} border={border} picture={picture} />
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" aria-label="Account" className="w-(--radix-dropdown-menu-trigger-width)">
        {compact ? (
          accounts
        ) : (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger aria-label="Switch account">
              <Identity {...user} border={border} picture={picture} detail="Switch account" />
              <ChevronRight aria-hidden className="text-muted-foreground" />
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64">{accounts}</DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="." search={showWindow("profile")} resetScroll={false} onClick={onNavigate}>
            <UserRound aria-hidden />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="." search={showWindow("settings")} resetScroll={false} onClick={onNavigate}>
            <Settings aria-hidden />
            Settings
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface IdentityProps {
  name: string;
  email: string;
  detail?: string;
  border?: BorderKey | null;
  picture?: string | null;
}

function Identity({ name, email, detail = email, border, picture }: IdentityProps) {
  return (
    <>
      <Avatar name={name} border={border ?? null} picture={picture ?? null} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
    </>
  );
}

function Accounts({ user }: { user: CurrentUser }) {
  const { data: accounts = [], isError } = useQuery(accountsQuery);
  const { border } = useLook();
  const { avatar } = usePictures();
  const change = useMutation({ mutationFn: switchAccount });
  const others = accounts.filter(({ id }) => id !== user.id);
  return (
    <>
      <DropdownMenuRadioGroup value={user.id} aria-label="Accounts">
        {[user, ...others].map((account) => (
          <DropdownMenuRadioItem
            key={account.id}
            value={account.id}
            disabled={change.isPending || change.isSuccess}
            onSelect={(event) => {
              const other = others.find(({ id }) => id === account.id);
              if (!other) return;
              // Stays open until the page starts over, or to say what went wrong.
              event.preventDefault();
              change.mutate(other.token);
            }}
          >
            <Identity
              name={account.name}
              email={account.email}
              border={account.id === user.id ? border : null}
              picture={account.id === user.id ? avatar : null}
            />
            <DropdownMenuItemIndicator>
              <Check aria-label="Current account" />
            </DropdownMenuItemIndicator>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      {(isError || change.isError) && (
        <p role="alert" className="px-2.5 py-2 text-xs text-destructive">
          {change.isError ? "Couldn't switch. You may need to add that account again." : "Couldn't load your other accounts."}
        </p>
      )}
      <DropdownMenuSeparator />
      {others.length + 1 < MAX_ACCOUNTS ? (
        <DropdownMenuItem asChild>
          <Link to="/sign-in" search={{ add: true }}>
            <Plus aria-hidden />
            Add account
          </Link>
        </DropdownMenuItem>
      ) : (
        <p className="px-2.5 py-2 text-xs text-muted-foreground">You can use up to {MAX_ACCOUNTS} accounts here.</p>
      )}
    </>
  );
}
