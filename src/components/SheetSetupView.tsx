import React from 'react';
import {
  ExternalLink,
  FileSpreadsheet,
  FolderSync,
  TableProperties,
} from 'lucide-react';
import { SpreadsheetMeta } from '../types/emailLedger';
import { STANDARD_HEADERS } from '../lib/googleSheets';

interface SheetSetupViewProps {
  spreadsheet: SpreadsheetMeta | null;
  activeSheetTitle: string;
  hasStandardHeaders: boolean;
  isSheetEmpty: boolean;
  onSelectTab: (tabTitle: string) => void;
  onRequestInitHeaders: () => void;
  onOpenConnectModal: () => void;
}

export const SheetSetupView: React.FC<SheetSetupViewProps> = ({
  spreadsheet,
  activeSheetTitle,
  hasStandardHeaders,
  isSheetEmpty,
  onSelectTab,
  onRequestInitHeaders,
  onOpenConnectModal,
}) => {
  if (!spreadsheet) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No Google Sheet connected
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
          Create a new Google Sheet or link an existing spreadsheet to store your email accounts.
        </p>
        <div className="mt-5">
          <button
            type="button"
            onClick={onOpenConnectModal}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Connect Google Sheet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900">
              {spreadsheet.title}
            </h2>
            <p className="mt-1 truncate font-mono text-xs text-slate-500">
              Spreadsheet ID: {spreadsheet.spreadsheetId}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={spreadsheet.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-4 w-4" />
              Open in Google Sheets
            </a>
            <button
              type="button"
              onClick={onOpenConnectModal}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <FolderSync className="h-4 w-4" />
              Switch Sheet
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Worksheet Tab
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Select which tab in this spreadsheet stores your email directory.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {spreadsheet.sheets.map((tab) => {
                const isSelected = tab.title === activeSheetTitle;
                return (
                  <button
                    key={tab.sheetId}
                    type="button"
                    onClick={() => onSelectTab(tab.title)}
                    className={`min-h-10 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {tab.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Column Structure (A1:H1)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {hasStandardHeaders
                ? 'Standard MailLedger columns detected on Row 1.'
                : isSheetEmpty
                  ? 'This worksheet tab is empty. Initialize Row 1 headers before adding rows.'
                  : 'Row 1 does not match standard headers. You can initialize Row 1 headers if this tab is meant for MailLedger.'}
            </p>
            {!hasStandardHeaders && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onRequestInitHeaders}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <TableProperties className="h-4 w-4" />
                  Initialize Row 1 Headers
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Google Sheets Column Mapping
          </h3>
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0">
          {STANDARD_HEADERS.map((header, idx) => (
            <div key={header} className="px-4 py-3">
              <p className="font-mono text-xs text-slate-400">
                Col {String.fromCharCode(65 + idx)}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-800">
                {header}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
