import React from 'react';
import { cn } from '../../lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'glass' | 'elevated' | 'interactive';
  metallic?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = 'default', metallic = false, children, ...props }, ref) => {
    const variants = {
      default: 'glass-panel',
      glass: 'glass-card',
      elevated: 'glass-panel-elevated',
      interactive:
        'glass-card hover:border-primary/50 hover:shadow-xl hover:shadow-primary/10 transition-[border-color,box-shadow,background-color,transform] duration-150 motion-reduce:transition-none motion-reduce:transform-none cursor-pointer active:scale-[0.99]',
    };

    return (
      <div
        ref={ref}
        className={cn(
          'rounded-2xl p-5 sm:p-6',
          variants[variant],
          metallic && 'metallic-edge',
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
Card.displayName = 'Card';

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('flex items-center justify-between gap-4 mb-4', className)} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  children,
  ...props
}) => (
  <h3 className={cn('text-base font-semibold text-foreground tracking-tight', className)} {...props}>
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  className,
  children,
  ...props
}) => (
  <p className={cn('text-xs text-muted-foreground mt-0.5', className)} {...props}>
    {children}
  </p>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('', className)} {...props}>
    {children}
  </div>
);

