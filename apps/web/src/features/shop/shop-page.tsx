import {
  type BannerKey,
  type BorderKey,
  FREEZE_PRICE,
  type ItemKey,
  levelOf,
  type Look,
  MAX_FREEZES,
  OWN_BANNER,
  type OutfitKey,
  type Rewards,
  type ShopItem,
  shopItems,
  type Wardrobe,
} from "@budlearn/contracts";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Coins, Snowflake } from "lucide-react";
import type { ReactNode } from "react";
import { LoadError, Loading } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { currentUserQuery } from "@/features/auth";
import { Avatar, Banner, Bud, usePictures, wardrobeQuery } from "@/features/look";
import { PictureButton } from "@/features/pictures";
import { rewardsQuery } from "@/features/rewards";
import { api } from "@/lib/api";
import { timeZone } from "@/lib/days";
import { cn } from "@/lib/utils";
import { PurchaseDialog } from "./purchase-dialog";

const sections: { part: ShopItem["part"]; title: string; description: string }[] = [
  { part: "outfit", title: "Outfits for Bud", description: "Bud wears them everywhere, as many at once as you like." },
  { part: "border", title: "Avatar borders", description: "Drawn around your avatar." },
  { part: "banner", title: "Profile banners", description: "Across the top of your profile." },
];

type Wearable = Pick<ShopItem, "part"> & { key: ItemKey | typeof OWN_BANNER };

const wears = (look: Look, { part, key }: Wearable) =>
  part === "outfit" ? look.outfits.some((outfit) => outfit === key) : look[part] === key;

/** The look with this put on. Outfits go together, while a border or banner replaces the one before. */
const putOn = (look: Look, { part, key }: Wearable): Look =>
  part === "outfit" ? { ...look, outfits: [...look.outfits, key as OutfitKey] } : { ...look, [part]: key };

const takeOff = (look: Look, { part, key }: Wearable): Look =>
  part === "outfit" ? { ...look, outfits: look.outfits.filter((outfit) => outfit !== key) } : { ...look, [part]: null };

export function ShopPage() {
  const rewards = useQuery(rewardsQuery);
  const wardrobe = useQuery(wardrobeQuery);
  const retry = () => void Promise.all([rewards.refetch(), wardrobe.refetch()]);
  return (
    <div data-wide>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Shop</h1>
        {rewards.data && (
          <p className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium tabular-nums">
            <Coins aria-hidden className="size-4 text-coin" />
            {rewards.data.coins.toLocaleString()} <span className="sr-only">coins</span>
          </p>
        )}
      </div>
      <p className="mt-2 text-muted-foreground">Spend the coins you earn by studying. Your XP and level never go down.</p>
      {rewards.data && wardrobe.data ? (
        <Shelves rewards={rewards.data} wardrobe={wardrobe.data} />
      ) : rewards.isError || wardrobe.isError ? (
        <LoadError message="Couldn't load the shop." onRetry={retry} />
      ) : (
        <Loading label="Loading the shop…" />
      )}
    </div>
  );
}

function Shelves({ rewards, wardrobe: { owned, look } }: { rewards: Rewards; wardrobe: Wardrobe }) {
  const queryClient = useQueryClient();
  const { data: user } = useSuspenseQuery(currentUserQuery);
  const name = user?.name ?? "";
  const { level } = levelOf(rewards.xp);
  const show = (wardrobe: Wardrobe) => queryClient.setQueryData(wardrobeQuery.queryKey, wardrobe);
  const wear = useMutation({ mutationFn: api.saveLook, onSuccess: show });
  const { freezes } = rewards.streak;
  const pictures = usePictures();

  function wearButton(itemName: string, item: Wearable) {
    const worn = wears(look, item);
    return (
      <Button
        size="sm"
        variant={worn ? "secondary" : "default"}
        aria-label={`${worn ? "Take off" : "Wear"} ${itemName}`}
        disabled={wear.isPending}
        onClick={() => wear.mutate(worn ? takeOff(look, item) : putOn(look, item))}
      >
        {worn ? "Take off" : "Wear"}
      </Button>
    );
  }

  return (
    <div className="items-start gap-x-10 wide:grid wide:grid-cols-[26rem_minmax(0,1fr)]">
      {/* Stays in view beside the shelves, so the student sees what they put on. */}
      <div className="wide:sticky wide:top-0">
        <div className="mt-8 max-w-md wide:max-w-none">
          <Preview name={name} level={level} look={look} />
        </div>
        <p role="status" className="mt-2 min-h-5 text-sm text-destructive">
          {wear.isError && "Couldn't change your look. Try again."}
        </p>

        <section className="mt-6">
          <h2 className="mb-3 font-medium">Streak freeze</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-freeze/12 text-freeze">
              <Snowflake aria-hidden className="size-6" />
            </span>
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium">
                You have {freezes} of {MAX_FREEZES}
              </p>
              <p className="text-sm text-muted-foreground">Covers a day you miss, so your streak goes on. It's used automatically.</p>
            </div>
            {freezes < MAX_FREEZES ? (
              <PurchaseDialog
                name="Streak freeze"
                description="Covers the next day you miss. It can't bring back a streak you already lost."
                price={FREEZE_PRICE}
                coins={rewards.coins}
                buy={(id) => api.buyFreeze({ id, timeZone: timeZone() })}
              />
            ) : (
              <span className="text-sm text-muted-foreground">Full</span>
            )}
          </div>
        </section>
      </div>
      <div>
        {sections.map(({ part, title, description }) => (
          <section key={part} className="mt-12 wide:first:mt-8">
            <h2 className="font-medium">{title}</h2>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">{description}</p>
            <ul
              className={cn(
                "grid gap-3",
                part === "banner"
                  ? "sm:grid-cols-2 lg:grid-cols-3 min-[110rem]:grid-cols-4"
                  : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 min-[110rem]:grid-cols-7",
              )}
            >
              {shopItems
                .filter((item) => item.part === part)
                .map((item) => {
                  const worn = wears(look, item);
                  return (
                    <Card key={item.key} name={item.name} worn={worn} picture={<Picture item={item} name={name} level={level} />}>
                      {owned.includes(item.key) ? (
                        wearButton(item.name, item)
                      ) : (
                        <PurchaseDialog
                          name={item.name}
                          description="It's yours to keep."
                          price={item.price}
                          coins={rewards.coins}
                          buy={async () => show(await api.buyItem(item.key))}
                          preview={<Preview name={name} level={level} look={putOn(look, item)} />}
                        />
                      )}
                    </Card>
                  );
                })}
              {part === "banner" && (
                <Card
                  name="Your own picture"
                  worn={look.banner === OWN_BANNER && pictures.banner !== null}
                  picture={<Banner banner={OWN_BANNER} picture={pictures.banner} className="h-24" />}
                >
                  <div className="flex gap-2 [&>button]:flex-1">
                    <PictureButton kind="banner" variant="outline" size="sm">
                      {pictures.banner ? "Change" : "Upload, free"}
                    </PictureButton>
                    {pictures.banner && wearButton("Your own picture", { part: "banner", key: OWN_BANNER })}
                  </div>
                </Card>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

interface CardProps {
  name: string;
  worn: boolean;
  picture: ReactNode;
  /** What can be done with it. */
  children: ReactNode;
}

function Card({ name, worn, picture, children }: CardProps) {
  return (
    <li className={cn("flex flex-col overflow-hidden rounded-xl border bg-card", worn && "border-foreground")}>
      {picture}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3 [&>button]:w-full">
        <h3 className="text-sm font-medium">{name}</h3>
        {children}
      </div>
    </li>
  );
}

/** The student's look, all together. */
function Preview({ name, level, look }: { name: string; level: number; look: Look }) {
  const pictures = usePictures();
  return (
    <div data-testid="look" className="relative overflow-hidden rounded-xl border bg-card">
      <Banner banner={look.banner} picture={pictures.banner} className="h-28" />
      <div className="flex items-end gap-3 px-4 pb-4">
        <Avatar name={name} border={look.border} picture={pictures.avatar} className="-mt-8 size-18 text-xl ring-4 ring-card" />
        <p className="min-w-0 flex-1 truncate pr-24 font-medium">{name}</p>
      </div>
      <Bud level={level} mood="happy" outfits={look.outfits} className="absolute right-4 bottom-2 h-26" />
    </div>
  );
}

function Picture({ item: { part, key }, name, level }: { item: ShopItem; name: string; level: number }): ReactNode {
  const pictures = usePictures();
  if (part === "banner") return <Banner banner={key as BannerKey} className="h-24" />;
  return (
    <div className="flex h-36 items-end justify-center bg-muted/50 pb-3">
      {part === "border" ? (
        <Avatar name={name} border={key as BorderKey} picture={pictures.avatar} className="mb-4 size-20 text-2xl" />
      ) : (
        <Bud level={level} mood="happy" outfits={[key as OutfitKey]} className="h-24" />
      )}
    </div>
  );
}
