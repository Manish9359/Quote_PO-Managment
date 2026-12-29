import React from 'react';
import { cn } from '../../lib/utils';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, options, placeholder, children, id, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : generatedId);

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label htmlFor={selectId} className="block text-xs font-semibold text-foreground/80 tracking-wide">
            {label}
            {props.required && <span className="text-danger ml-0.5">*</span>}
          </label>
        )}
        <div className="relative">
          <select
            id={selectId}
            ref={ref}
            aria-label={props['aria-label'] || label || placeholder || 'Select option'}
            className={cn(
              'w-full appearance-none rounded-lg bg-surface/70 border border-white/[0.1] px-3.5 py-2.5 pr-9 text-xs sm:text-sm text-foreground transition-colors duration-140 motion-reduce:transition-none shadow-inner',
              'hover:border-primary/40 active:translate-y-px motion-reduce:transform-none',
              'focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary focus:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
              error && 'border-danger focus:ring-danger focus:border-danger',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" disabled className="bg-surface text-muted-foreground">
                {placeholder}
              </option>
            )}
            {options
              ? options.map(opt => (
                  <option key={opt.value} value={opt.value} className="bg-surface text-foreground py-2">
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
        {error && <p className="text-xs text-danger font-medium mt-1">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';
