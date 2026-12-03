import React from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md bg-light-surface-container-lowest border-2 border-light-on-surface p-gutter-lg flex flex-col gap-gutter-md">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
            CONFIRM ACTION
          </p>
          <h2 id="confirm-dialog-title" className="font-headline text-headline-md text-light-on-surface mt-1">
            {title}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-gutter-md min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
          >
            Keep as is
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-gutter-md min-h-[44px] font-label text-label-md ${
              destructive
                ? 'bg-light-error text-light-on-error'
                : 'bg-light-primary text-light-on-primary'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
