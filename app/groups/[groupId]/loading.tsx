import { SkeletonRow } from "@/components/SkeletonRow";

/** Same shape as the dashboard: title, date, the wire still straight, then the timeline. */
export default function Loading() {
  return (
    <div className="min-h-dvh">
      <div className="h-18" />
      <main className="mx-auto max-w-[1240px] px-4 pt-10 pb-28 sm:px-8 sm:pt-14 lg:px-12">
        <div className="h-10 w-3/5 animate-pulse rounded-full bg-surface-container-high sm:h-14" />
        <div className="mt-4 h-5 w-48 animate-pulse rounded-full bg-surface-container-high" />
        <div data-heat="cold" className="flex h-72 items-end sm:h-80">
          <div className="straight-wire" />
        </div>
        <div className="mt-24 flex max-w-3xl flex-col gap-3">
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </div>
      </main>
    </div>
  );
}
