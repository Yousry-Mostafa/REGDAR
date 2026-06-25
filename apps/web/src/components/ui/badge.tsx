import { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info';
}

export function Badge({
  className,
  variant = 'primary',
  ...props
}: BadgeProps) {
  const baseStyle =
    'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold';

  const variants = {
    primary: 'bg-accent/15 text-accent border border-accent/25',
    secondary: 'bg-card-light text-foreground border border-border',
    success: 'bg-success/15 text-success border border-success/25',
    warning: 'bg-warning/15 text-warning border border-warning/25',
    danger: 'bg-danger/15 text-danger border border-danger/25',
    info: 'bg-blue-500/15 text-blue-400 border border-blue-500/25',
  };

  return (
    <span className={cn(baseStyle, variants[variant], className)} {...props} />
  );
}
