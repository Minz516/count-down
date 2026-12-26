export function SkeletonRow() {
  return (
    <div className="flex items-center gap-5 py-4">
      <span className="size-3 shrink-0 animate-pulse rounded-full bg-surface-container-highest" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="h-5 w-1/2 animate-pulse rounded-full bg-surface-container-high" />
        <div className="h-4 w-1/3 animate-pulse rounded-full bg-surface-container" />
      </div>
      <div className="h-5 w-24 animate-pulse rounded-full bg-surface-container-high" />
    </div>
  );
}
