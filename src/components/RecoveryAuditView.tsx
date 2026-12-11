import React from 'react';
import { AlertTriangle, CheckCircle2, Pencil, XCircle } from 'lucide-react';
import { EmailAccountRecord } from '../types/emailLedger';
import { analyzeRecord } from '../lib/emailValidation';

interface RecoveryAuditViewProps {
  records: EmailAccountRecord[];
  onEdit: (record: EmailAccountRecord) => void;
}

export const RecoveryAuditView: React.FC<RecoveryAuditViewProps> = ({
  records,
  onEdit,
}) => {
  const analyzed = records.map((record) => ({
    record,
    analysis: analyzeRecord(record),
  }));

  const flagged = analyzed.filter((item) => item.analysis.status !== 'complete');
  const complete = analyzed.filter((item) => item.analysis.status === 'complete');

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <h2 className="text-base font-semibold text-slate-900">
          Recovery &amp; Redundancy Audit
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Verifies that every primary email has two distinct alternative emails and an independent recovery email address.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-sm">
          <span className="font-mono tabular-nums text-slate-700">
            {records.length} total records
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-emerald-700">
            {complete.length} fully protected
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-amber-700">
            {flagged.length} needing attention
          </span>
        </div>
      </div>

      {flagged.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-8">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              All accounts pass the 1 + 2 + 1 check
            </p>
            <p className="mt-0.5 text-sm text-slate-500">
              Every record has a valid primary email, two alternative emails, and a separate recovery email.
            </p>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {flagged.map(({ record, analysis }) => (
            <div
              key={`${record.id}-${record.rowIndex}`}
              className="flex flex-col justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  {analysis.status === 'conflict' ? (
                    <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <span className="truncate text-sm font-semibold text-slate-900">
                    {record.label || 'Unlabeled Account'}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="truncate font-mono text-xs text-slate-600">
                    {record.primaryEmail || 'No primary email'}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {analysis.issues.join(' · ')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onEdit(record)}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" />
                Fix Record
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
