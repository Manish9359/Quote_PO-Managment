import React from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'glass';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-[color,background-color,border-color,opacity,box-shadow,transform] duration-150 motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer rounded-lg';

    const variants = {
      primary:
        'bg-primary text-primary-foreground hover:brightness-110 shadow-lg shadow-primary/30 border border-primary/40 active:scale-[0.98]',
      secondary:
        'bg-secondary/15 text-secondary border border-secondary/35 hover:bg-secondary/25 active:scale-[0.98] shadow-sm',
      outline:
        'border border-white/[0.1] hover:bg-white/[0.08] hover:border-white/[0.2] text-foreground active:scale-[0.98] backdrop-blur-md',
      ghost: 'hover:bg-white/[0.07] text-foreground/80 hover:text-foreground active:scale-[0.98]',
      danger:
        'bg-danger text-danger-foreground hover:bg-danger/90 shadow-md shadow-danger/25 border border-danger/40 active:scale-[0.98]',
      glass:
        'glass-panel hover:bg-white/[0.1] text-foreground border-white/[0.1] active:scale-[0.98]',
    };

    const sizes = {
      sm: 'text-xs px-2.5 py-1.5 gap-1.5',
      md: 'text-sm px-3.5 py-2 gap-2',
      lg: 'text-base px-5 py-2.5 gap-2.5',
      icon: 'h-9 w-9 p-0',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        {!isLoading && leftIcon && <span className="shrink-0">{leftIcon}</span>}
        {children}
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);
Button.displayName = 'Button';
