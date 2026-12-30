/** How far along something is. The numbers are always beside it, so the bar itself is only for the eye. */
export function Meter({ value, max }: { value: number; max: number }) {
  return (
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-muted">
      <span
        className="block h-full rounded-full bg-xp transition-[width] duration-700 ease-out"
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </span>
  );
}
