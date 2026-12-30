import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { rewardsQuery } from "@/features/rewards";
import { errorMessage } from "@/lib/errors";
import { plural } from "@/lib/text";

interface PurchaseDialogProps {
  name: string;
  description: string;
  price: number;
  coins: number;
  /** Gets the same id when a failed purchase is tried again. */
  buy: (id: string) => Promise<unknown>;
  /** How it will look. */
  preview?: ReactNode;
}

/** The price as a button, which asks before any coins are spent. */
export function PurchaseDialog({ name, description, price, coins, buy, preview }: PurchaseDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const purchase = useMutation({
    mutationFn: async () => {
      await buy(id);
      await queryClient.invalidateQueries({ queryKey: rewardsQuery.queryKey });
    },
    onSuccess: () => setOpen(false),
  });
  const missing = price - coins;

  function handleOpenChange(next: boolean) {
    if (next) {
      setId(crypto.randomUUID());
      purchase.reset();
    }
    setOpen(next);
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`${name}, ${price} coins`} className="tabular-nums">
          <Coins aria-hidden className="text-coin" />
          {price}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        {preview}
        <AlertDialogHeader>
          <AlertDialogTitle>{name}</AlertDialogTitle>
          <AlertDialogDescription>
            {description}{" "}
            {missing > 0
              ? `It costs ${price} coins, so you need ${missing} more. Quests and achievements bring coins.`
              : `You'll have ${plural(coins - price, "coin")} left.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {purchase.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(purchase.error, "Couldn't buy this. Try again.")}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{missing > 0 ? "Close" : "Cancel"}</AlertDialogCancel>
          {missing <= 0 && (
            <Button disabled={purchase.isPending} onClick={() => purchase.mutate()}>
              {purchase.isPending ? "Buying…" : `Buy for ${price} coins`}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
