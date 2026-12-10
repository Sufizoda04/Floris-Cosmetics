import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-line/70', className)} aria-hidden />;
}

/** Katalog kartochkasi o'rnidagi skeleton. */
export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-3xl bg-surface p-2.5">
      <Skeleton className="aspect-square w-full rounded-2xl" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-5 w-1/2" />
    </div>
  );
}
