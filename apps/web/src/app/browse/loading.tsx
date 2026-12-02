import { Skeleton } from '@kuchbhi/ui';

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-[78vh] min-h-[520px] w-full rounded-none" />
      <RowsSkeleton />
    </div>
  );
}

export function RowsSkeleton() {
  return (
    <div className="mt-8 space-y-10 px-4 sm:px-8">
      {[0, 1, 2].map((r) => (
        <div key={r}>
          <Skeleton className="mb-3 h-6 w-48" />
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((c) => (
              <Skeleton key={c} className="aspect-video w-[18rem] shrink-0" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
