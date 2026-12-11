import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { EmailAccountDraft, EmailAccountRecord } from '../types/emailLedger';
import { analyzeRecord, validateDraftForSave } from '../lib/emailValidation';

interface AccountEditorModalProps {
  isOpen: boolean;
  editingRecord: EmailAccountRecord | null;
  onClose: () => void;
  onRequestSave: (draft: EmailAccountDraft, editingRecord: EmailAccountRecord | null) => void;
}

const EMPTY_DRAFT: EmailAccountDraft = {
  label: '',
  primaryEmail: '',
  altEmail1: '',
  altEmail2: '',
  recoveryEmail: '',
  notes: '',
};

export const AccountEditorModal: React.FC<AccountEditorModalProps> = ({
  isOpen,
  editingRecord,
  onClose,
  onRequestSave,
}) => {
  const [draft, setDraft] = useState<EmailAccountDraft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (editingRecord) {
        setDraft({
          label: editingRecord.label,
          primaryEmail: editingRecord.primaryEmail,
          altEmail1: editingRecord.altEmail1,
          altEmail2: editingRecord.altEmail2,
          recoveryEmail: editingRecord.recoveryEmail,
          notes: editingRecord.notes,
        });
      } else {
        setDraft(EMPTY_DRAFT);
      }
      setError(null);
    }
  }, [isOpen, editingRecord]);

  if (!isOpen) return null;

  const liveAnalysis = analyzeRecord(draft);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateDraftForSave(draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    onRequestSave(draft, editingRecord);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-editor-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="account-editor-title"
              className="text-lg font-semibold text-slate-900"
            >
              {editingRecord ? 'Edit Email Record' : 'Add Email Record'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              1 primary email · 2 alternative emails · 1 recovery email
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="field-label"
                className="block text-sm font-medium text-slate-700"
              >
                Account Label
              </label>
              <input
                id="field-label"
                type="text"
                value={draft.label}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, label: e.target.value }))
                }
                placeholder="e.g. Work Workspace, Banking & Finance, Personal"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="field-primary"
                className="block text-sm font-medium text-slate-900"
              >
                1. Primary Email <span className="text-red-600">*</span>
              </label>
              <input
                id="field-primary"
                type="email"
                required
                value={draft.primaryEmail}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, primaryEmail: e.target.value }))
                }
                placeholder="primary@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="field-alt1"
                className="block text-sm font-medium text-slate-700"
              >
                2. Alternative Email 1
              </label>
              <input
                id="field-alt1"
                type="email"
                value={draft.altEmail1}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, altEmail1: e.target.value }))
                }
                placeholder="alt.one@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="field-alt2"
                className="block text-sm font-medium text-slate-700"
              >
                3. Alternative Email 2
              </label>
              <input
                id="field-alt2"
                type="email"
                value={draft.altEmail2}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, altEmail2: e.target.value }))
                }
                placeholder="alt.two@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="field-recovery"
                className="block text-sm font-medium text-slate-900"
              >
                4. Recovery Email
              </label>
              <input
                id="field-recovery"
                type="email"
                value={draft.recoveryEmail}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, recoveryEmail: e.target.value }))
                }
                placeholder="recovery.backup@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="field-notes"
                className="block text-sm font-medium text-slate-700"
              >
                Notes
              </label>
              <input
                id="field-notes"
                type="text"
                value={draft.notes}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Optional note (e.g. Hardware key enabled, domain alias)"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="flex items-start justify-between gap-4 border-t border-slate-200 pt-4 text-xs">
            <div className="flex items-start gap-2">
              {liveAnalysis.status === 'complete' ? (
                <>
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="text-emerald-700">
                    All 4 email slots filled and distinct
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      liveAnalysis.status === 'conflict'
                        ? 'text-red-600'
                        : 'text-amber-600'
                    }`}
                  />
                  <span className="text-slate-600">
                    {liveAnalysis.issues.length > 0
                      ? liveAnalysis.issues.join(' · ')
                      : `${liveAnalysis.filledSlots} of 4 slots filled`}
                  </span>
                </>
              )}
            </div>
            <span className="shrink-0 font-mono tabular-nums text-slate-500">
              {liveAnalysis.filledSlots}/4 filled
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {editingRecord ? 'Review Update' : 'Review & Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
