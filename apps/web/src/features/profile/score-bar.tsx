/** A score out of 100. The number is always beside it, so the bar itself is only for the eye. */
export function ScoreBar({ score }: { score: number }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-r-full bg-foreground" style={{ width: `${score}%` }} />
      </span>
      <span className="w-11 shrink-0 text-right text-sm tabular-nums">{score}%</span>
    </span>
  );
}
