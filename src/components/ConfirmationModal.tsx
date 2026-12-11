import React, { useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { ConfirmationAction } from '../types/emailLedger';

interface ConfirmationModalProps {
  action: ConfirmationAction | null;
  onClose: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  action,
  onClose,
}) => {
  const [isExecuting, setIsExecuting] = useState(false);

  if (!action) return null;

  const handleConfirm = async () => {
    setIsExecuting(true);
    try {
      await action.onConfirm();
      onClose();
    } finally {
      setIsExecuting(false);
    }
  };

  const isDanger = action.variant === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isDanger
                  ? 'bg-red-50 text-red-600'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <Check className="h-5 w-5" />
              )}
            </div>
            <h2
              id="confirm-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExecuting}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-600">
            {action.description}
          </p>

          {action.details.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70">
              {action.details.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm"
                >
                  <span className="shrink-0 font-medium text-slate-500">
                    {item.label}
                  </span>
                  <span className="truncate font-mono text-xs text-slate-900">
                    {item.value || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isExecuting}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isExecuting}
            className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
              isDanger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {isExecuting ? 'Saving to Sheet…' : action.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
