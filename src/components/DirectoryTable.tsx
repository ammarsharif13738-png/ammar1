import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { EmailAccountRecord } from '../types/emailLedger';
import { analyzeRecord } from '../lib/emailValidation';
import { EmailCell } from './EmailCell';

interface DirectoryTableProps {
  records: EmailAccountRecord[];
  totalCount: number;
  isLoading: boolean;
  onEdit: (record: EmailAccountRecord) => void;
  onDelete: (record: EmailAccountRecord) => void;
  onAddNew: () => void;
  onClearFilters: () => void;
}

export const DirectoryTable: React.FC<DirectoryTableProps> = ({
  records,
  totalCount,
  isLoading,
  onEdit,
  onDelete,
  onAddNew,
  onClearFilters,
}) => {
  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="divide-y divide-slate-200">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-6 items-center gap-4 px-5 py-3.5"
            >
              <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
              <div className="ml-auto h-4 w-16 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
        <h3 className="text-base font-semibold text-slate-900">
          No email records in this sheet yet
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
          Add your first account row to store 1 primary email, 2 alternative emails, and 1 recovery email directly in your connected Google Sheet.
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add First Account
          </button>
        </div>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <h3 className="text-base font-semibold text-slate-900">
          No matching accounts
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          No rows matched your current search or filter selection.
        </p>
        <div className="mt-5">
          <button
            type="button"
            onClick={onClearFilters}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Reset Filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
              <th className="w-16 px-4 py-3 font-mono tabular-nums">Row</th>
              <th className="w-56 px-4 py-3">Account &amp; Status</th>
              <th className="px-4 py-3">1. Primary Email</th>
              <th className="px-4 py-3">2. Alternative 1</th>
              <th className="px-4 py-3">3. Alternative 2</th>
              <th className="px-4 py-3">4. Recovery Email</th>
              <th className="w-24 px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {records.map((record) => {
              const analysis = analyzeRecord(record);

              return (
                <tr
                  key={`${record.id}-${record.rowIndex}`}
                  className="transition-colors hover:bg-slate-50/70"
                >
                  <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums text-slate-500">
                    {record.rowIndex}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {record.label || 'Unlabeled Account'}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 text-xs">
                        {analysis.status === 'complete' && (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span className="font-medium text-emerald-700">
                              Complete
                            </span>
                          </>
                        )}
                        {analysis.status === 'incomplete' && (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span className="font-medium text-amber-700">
                              {analysis.filledSlots}/4 slots
                            </span>
                          </>
                        )}
                        {analysis.status === 'conflict' && (
                          <>
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                            <span className="font-medium text-red-700">
                              Conflict
                            </span>
                          </>
                        )}
                        {record.notes && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span
                              title={record.notes}
                              className="truncate text-slate-500"
                            >
                              {record.notes}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="max-w-[210px] px-4 py-3.5 align-top">
                    <EmailCell
                      email={record.primaryEmail}
                      slotLabel="Primary email"
                      emphasize
                    />
                  </td>

                  <td className="max-w-[200px] px-4 py-3.5 align-top">
                    <EmailCell
                      email={record.altEmail1}
                      slotLabel="Alternative email 1"
                    />
                  </td>

                  <td className="max-w-[200px] px-4 py-3.5 align-top">
                    <EmailCell
                      email={record.altEmail2}
                      slotLabel="Alternative email 2"
                    />
                  </td>

                  <td className="max-w-[200px] px-4 py-3.5 align-top">
                    <EmailCell
                      email={record.recoveryEmail}
                      slotLabel="Recovery email"
                    />
                  </td>

                  <td className="px-4 py-3 align-top text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(record)}
                        title="Edit record"
                        aria-label={`Edit ${record.primaryEmail || record.label}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(record)}
                        title="Delete row from sheet"
                        aria-label={`Delete ${record.primaryEmail || record.label}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
