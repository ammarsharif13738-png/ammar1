import React, { useState } from 'react';
import { FileSpreadsheet, Link2, Plus, X } from 'lucide-react';
import { extractSpreadsheetId } from '../lib/googleSheets';
import { RecentSheetBookmark } from '../types/emailLedger';

interface ConnectSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateNew: (title: string) => Promise<void>;
  onConnectExisting: (spreadsheetId: string) => Promise<void>;
  recentSheets: RecentSheetBookmark[];
  isBusy: boolean;
}

export const ConnectSheetModal: React.FC<ConnectSheetModalProps> = ({
  isOpen,
  onClose,
  onCreateNew,
  onConnectExisting,
  recentSheets,
  isBusy,
}) => {
  const [newTitle, setNewTitle] = useState('MailLedger — Email & Recovery Directory');
  const [sheetInput, setSheetInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);
    await onCreateNew(newTitle.trim() || 'MailLedger — Email & Recovery Directory');
  };

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(sheetInput);
    if (!id) {
      setInputError('Enter a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }
    setInputError(null);
    await onConnectExisting(id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-sheet-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            <h2
              id="connect-sheet-title"
              className="text-lg font-semibold text-slate-900"
            >
              Connect Google Sheet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          <form onSubmit={handleCreate} className="space-y-3 px-6 py-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Create a new Google Sheet
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Creates a formatted spreadsheet in your Google account with columns for Primary, Alternative 1, Alternative 2, and Recovery email.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Spreadsheet title"
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                {isBusy ? 'Creating…' : 'Create Sheet'}
              </button>
            </div>
          </form>

          <form onSubmit={handleLink} className="space-y-3 px-6 py-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Link an existing Google Sheet
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Paste the full Google Sheets URL or the Spreadsheet ID.
              </p>
            </div>
            {inputError && (
              <p className="text-xs font-medium text-red-600">{inputError}</p>
            )}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Link2 className="h-4 w-4" />
                Open Sheet
              </button>
            </div>
          </form>

          {recentSheets.length > 0 && (
            <div className="space-y-3 px-6 py-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Recent Spreadsheets
              </h3>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {recentSheets.map((item) => (
                  <button
                    key={item.spreadsheetId}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onConnectExisting(item.spreadsheetId)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                        {item.sheetTitle} · {item.spreadsheetId}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-blue-700">
                      Open
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
