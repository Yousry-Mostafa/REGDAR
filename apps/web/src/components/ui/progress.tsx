import { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  value?: number;
}

export function Progress({ className, value = 0, ...props }: ProgressProps) {
  const percent = Math.min(100, Math.max(0, value));

  return (
    <div
      className={cn(
        'relative h-2 w-full overflow-hidden rounded-full bg-slate-800',
        className,
      )}
      {...props}
    >
      <div
        className="h-full w-full flex-1 bg-accent transition-all duration-300 ease-in-out"
        style={{ transform: `translateX(-${100 - percent}%)` }}
      />
    </div>
  );
}
