import { SkeletonRow } from "@/components/SkeletonRow";

/** Mirrors app/groups/page.tsx: same container, and the same 1/2/3 column grid as the real list. */
export default function GroupsLoading() {
  return (
    <div className="min-h-dvh">
      <div className="h-18" />
      <main className="mx-auto max-w-[1240px] px-4 pt-8 pb-28 sm:px-8 md:pb-12 lg:px-12">
        <div className="mb-6 h-11 w-40 animate-pulse rounded-full bg-surface-container-high" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <SkeletonRow key={index} />
          ))}
        </div>
      </main>
    </div>
  );
}
