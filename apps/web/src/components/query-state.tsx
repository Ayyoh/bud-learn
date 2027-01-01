import { Button } from "@/components/ui/button";

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      {label}
    </p>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 py-8 text-sm">
      <p className="text-destructive">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
