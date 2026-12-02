import { Skeleton } from '@kuchbhi/ui';
import { RowsSkeleton } from '../../browse/loading';

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-[62vh] min-h-[420px] w-full rounded-none" />
      <RowsSkeleton />
    </div>
  );
}
