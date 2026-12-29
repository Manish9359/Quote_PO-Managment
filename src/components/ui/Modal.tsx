import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl' | '5xl' | '6xl' | '7xl' | 'full';
  showCloseButton?: boolean;
  variant?: 'modal' | 'drawer';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = 'md',
  showCloseButton = true,
  variant = 'modal',
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidths = {
    sm: 'max-w-sm w-full',
    md: 'max-w-md w-full',
    lg: 'max-w-lg w-full',
    xl: 'max-w-xl w-full',
    '2xl': 'max-w-2xl w-full',
    '4xl': 'max-w-4xl w-full sm:w-[85vw]',
    '5xl': 'max-w-5xl w-full sm:w-[88vw]',
    '6xl': 'max-w-6xl w-full sm:w-[92vw]',
    '7xl': 'max-w-7xl w-full sm:w-[95vw]',
    full: 'max-w-[96vw] w-full sm:w-[96vw]',
  };

  const isDrawer = variant === 'drawer';

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex overflow-hidden',
        isDrawer ? 'justify-end p-0' : 'items-center justify-center p-3 sm:p-5'
      )}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close modal backdrop"
        className="fixed inset-0 bg-black/70 cursor-default focus:outline-none transition-opacity animate-in fade-in duration-140 motion-reduce:transition-none motion-reduce:animate-none active:bg-black/75 disabled:opacity-50"
        onClick={onClose}
      />

      {/* Modal Dialog / Slide-Over Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative w-full flex flex-col bg-surface-elevated border-border shadow-2xl p-5 sm:p-6 text-foreground z-10 transition-colors duration-140 motion-reduce:transition-none motion-reduce:animate-none',
          isDrawer
            ? 'h-full max-w-2xl border-l rounded-none animate-in slide-in-from-right fade-in'
            : cn('max-h-[92vh] rounded-xl border animate-in zoom-in-95 fade-in', maxWidths[maxWidth])
        )}
      >
        <div className="flex items-start justify-between gap-4 mb-3 shrink-0">
          <div className="min-w-0 pr-2">
            {title && <h3 className="text-base sm:text-lg font-semibold tracking-tight text-foreground truncate">{title}</h3>}
            {description && <p className="text-xs text-muted-foreground mt-0.5 truncate">{description}</p>}
          </div>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-surface transition-colors motion-reduce:transition-none active:translate-y-px disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="overflow-y-auto pr-1 flex-1 min-h-0 custom-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
};
