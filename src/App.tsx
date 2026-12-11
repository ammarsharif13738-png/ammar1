import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderSync,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  TableProperties,
} from 'lucide-react';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/firebaseAuth';
import {
  appendEmailRecord,
  createEmailLedgerSpreadsheet,
  deleteEmailRecord,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  initializeSheetHeaders,
  readEmailRecords,
  SheetsApiError,
  STANDARD_HEADERS,
  updateEmailRecord,
} from './lib/googleSheets';
import { analyzeRecord, exportRecordsToCsv } from './lib/emailValidation';
import {
  ConfirmationAction,
  EmailAccountDraft,
  EmailAccountRecord,
  RecentSheetBookmark,
  SpreadsheetMeta,
} from './types/emailLedger';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { DirectoryTable } from './components/DirectoryTable';
import { AccountEditorModal } from './components/AccountEditorModal';
import { ConfirmationModal } from './components/ConfirmationModal';
import { ConnectSheetModal } from './components/ConnectSheetModal';
import { RecoveryAuditView } from './components/RecoveryAuditView';
import { SheetSetupView } from './components/SheetSetupView';

type ActiveView = 'directory' | 'audit' | 'setup';
type StatusFilter = 'all' | 'complete' | 'incomplete' | 'conflict';

const RECENT_SHEETS_STORAGE_KEY = 'mailledger_recent_sheets_v1';

function loadRecentSheets(): RecentSheetBookmark[] {
  try {
    const raw = localStorage.getItem(RECENT_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentSheets(items: RecentSheetBookmark[]): void {
  try {
    localStorage.setItem(RECENT_SHEETS_STORAGE_KEY, JSON.stringify(items.slice(0, 6)));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  const [activeView, setActiveView] = useState<ActiveView>('directory');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetMeta | null>(null);
  const [activeSheetTitle, setActiveSheetTitle] = useState<string>('');
  const [records, setRecords] = useState<EmailAccountRecord[]>([]);
  const [hasStandardHeaders, setHasStandardHeaders] = useState<boolean>(true);
  const [isSheetEmpty, setIsSheetEmpty] = useState<boolean>(false);

  const [recentSheets, setRecentSheets] = useState<RecentSheetBookmark[]>(() =>
    loadRecentSheets()
  );

  const [isLoadingSheet, setIsLoadingSheet] = useState<boolean>(false);
  const [isSheetBusy, setIsSheetBusy] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingRecord, setEditingRecord] = useState<EmailAccountRecord | null>(null);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState<boolean>(false);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<ConfirmationAction | null>(null);

  const [inlineNewTitle, setInlineNewTitle] = useState<string>(
    'MailLedger — Email & Recovery Directory'
  );
  const [inlineSheetInput, setInlineSheetInput] = useState<string>('');

  const recordRecentBookmark = useCallback(
    (meta: SpreadsheetMeta, sheetTitle: string) => {
      const next: RecentSheetBookmark = {
        spreadsheetId: meta.spreadsheetId,
        title: meta.title,
        sheetTitle,
        spreadsheetUrl: meta.spreadsheetUrl,
        lastOpenedAt: new Date().toISOString(),
      };
      setRecentSheets((prev) => {
        const filtered = prev.filter(
          (item) => item.spreadsheetId !== meta.spreadsheetId
        );
        const updated = [next, ...filtered].slice(0, 6);
        saveRecentSheets(updated);
        return updated;
      });
    },
    []
  );

  const handleApiError = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof SheetsApiError && (err.status === 401 || err.status === 403)) {
      clearAccessToken();
      setNeedsAuth(true);
      setErrorBanner(
        'Your Google Sheets session expired or lacks permission. Please sign in with Google again.'
      );
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    setErrorBanner(msg || fallbackMessage);
  }, []);

  const loadSheetRows = useCallback(
    async (meta: SpreadsheetMeta, sheetTitle: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsLoadingSheet(true);
      setErrorBanner(null);
      try {
        const result = await readEmailRecords(token, meta.spreadsheetId, sheetTitle);
        setRecords(result.records);
        setHasStandardHeaders(result.hasStandardHeaders);
        setIsSheetEmpty(result.isSheetEmpty);
        recordRecentBookmark(meta, sheetTitle);
      } catch (err) {
        handleApiError(err, 'Failed to load rows from Google Sheets.');
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleApiError, recordRecentBookmark]
  );

  const connectToSpreadsheet = useCallback(
    async (spreadsheetId: string, preferredTab?: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsSheetBusy(true);
      setErrorBanner(null);
      try {
        const meta = await fetchSpreadsheetMetadata(token, spreadsheetId);
        const matchedTab =
          meta.sheets.find((s) => s.title === preferredTab) ?? meta.sheets[0];
        if (!matchedTab) {
          throw new Error('The selected spreadsheet has no worksheet tabs.');
        }
        setSpreadsheet(meta);
        setActiveSheetTitle(matchedTab.title);
        setIsConnectModalOpen(false);
        await loadSheetRows(meta, matchedTab.title);
      } catch (err) {
        handleApiError(err, 'Unable to open that Google Sheet.');
      } finally {
        setIsSheetBusy(false);
      }
    },
    [handleApiError, loadSheetRows]
  );

  const handleCreateNewSheet = useCallback(
    async (title: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsSheetBusy(true);
      setErrorBanner(null);
      try {
        const { meta, defaultSheetTitle } = await createEmailLedgerSpreadsheet(
          token,
          title
        );
        setSpreadsheet(meta);
        setActiveSheetTitle(defaultSheetTitle);
        setIsConnectModalOpen(false);
        setNoticeBanner(`Created "${meta.title}" in Google Sheets.`);
        await loadSheetRows(meta, defaultSheetTitle);
      } catch (err) {
        handleApiError(err, 'Failed to create Google Sheet.');
      } finally {
        setIsSheetBusy(false);
      }
    },
    [handleApiError, loadSheetRows]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      (existingUser) => {
        setUser(existingUser);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setErrorBanner(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);

      // Re-open most recent spreadsheet automatically if user already linked one earlier
      if (spreadsheet && activeSheetTitle) {
        await loadSheetRows(spreadsheet, activeSheetTitle);
      } else if (recentSheets.length > 0) {
        const latest = recentSheets[0];
        await connectToSpreadsheet(latest.spreadsheetId, latest.sheetTitle);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      setErrorBanner(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setSpreadsheet(null);
    setActiveSheetTitle('');
    setRecords([]);
    setNoticeBanner(null);
    setErrorBanner(null);
  };

  const activeTabMeta = useMemo(() => {
    if (!spreadsheet) return null;
    return spreadsheet.sheets.find((s) => s.title === activeSheetTitle) ?? null;
  }, [spreadsheet, activeSheetTitle]);

  const handleSelectTab = async (tabTitle: string) => {
    if (!spreadsheet) return;
    setActiveSheetTitle(tabTitle);
    await loadSheetRows(spreadsheet, tabTitle);
  };

  const handleRefresh = async () => {
    if (!spreadsheet || !activeSheetTitle) return;
    await loadSheetRows(spreadsheet, activeSheetTitle);
  };

  const handleOpenAddModal = () => {
    setEditingRecord(null);
    setIsEditorOpen(true);
  };

  const handleOpenEditModal = (record: EmailAccountRecord) => {
    setEditingRecord(record);
    setIsEditorOpen(true);
  };

  const handleRequestSave = (
    draft: EmailAccountDraft,
    targetRecord: EmailAccountRecord | null
  ) => {
    if (!spreadsheet || !activeSheetTitle) return;

    const details = [
      { label: 'Spreadsheet', value: `${spreadsheet.title} (${activeSheetTitle})` },
      { label: 'Account Label', value: draft.label || 'Unlabeled' },
      { label: '1. Primary Email', value: draft.primaryEmail },
      { label: '2. Alternative 1', value: draft.altEmail1 || '—' },
      { label: '3. Alternative 2', value: draft.altEmail2 || '—' },
      { label: '4. Recovery Email', value: draft.recoveryEmail || '—' },
    ];

    if (targetRecord) {
      setPendingConfirmation({
        title: `Update Row ${targetRecord.rowIndex} in Google Sheets?`,
        description: `This will overwrite row ${targetRecord.rowIndex} in "${spreadsheet.title}" (${activeSheetTitle}) with the updated email addresses below.`,
        details,
        confirmLabel: 'Confirm Update',
        variant: 'primary',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            return;
          }
          try {
            await updateEmailRecord(
              token,
              spreadsheet.spreadsheetId,
              activeSheetTitle,
              targetRecord.id,
              targetRecord.rowIndex,
              draft
            );
            setIsEditorOpen(false);
            setNoticeBanner(`Updated row ${targetRecord.rowIndex} in Google Sheets.`);
            await loadSheetRows(spreadsheet, activeSheetTitle);
          } catch (err) {
            handleApiError(err, 'Failed to update row in Google Sheets.');
          }
        },
      });
    } else {
      setPendingConfirmation({
        title: 'Add Email Record to Google Sheets?',
        description: `This will append a new row to "${spreadsheet.title}" (${activeSheetTitle}) with the email addresses below.`,
        details,
        confirmLabel: 'Confirm & Add Row',
        variant: 'primary',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            return;
          }
          try {
            await appendEmailRecord(
              token,
              spreadsheet.spreadsheetId,
              activeSheetTitle,
              draft
            );
            setIsEditorOpen(false);
            setNoticeBanner('Added new email record to Google Sheets.');
            await loadSheetRows(spreadsheet, activeSheetTitle);
          } catch (err) {
            handleApiError(err, 'Failed to add row to Google Sheets.');
          }
        },
      });
    }
  };

  const handleRequestDelete = (record: EmailAccountRecord) => {
    if (!spreadsheet || !activeTabMeta) return;

    setPendingConfirmation({
      title: `Delete Row ${record.rowIndex} from Google Sheets?`,
      description: `This will permanently remove row ${record.rowIndex} from "${spreadsheet.title}" (${activeSheetTitle}). This cannot be undone from MailLedger.`,
      details: [
        { label: 'Account Label', value: record.label || 'Unlabeled' },
        { label: '1. Primary Email', value: record.primaryEmail || '—' },
        { label: '2. Alternative 1', value: record.altEmail1 || '—' },
        { label: '3. Alternative 2', value: record.altEmail2 || '—' },
        { label: '4. Recovery Email', value: record.recoveryEmail || '—' },
      ],
      confirmLabel: 'Delete Row',
      variant: 'danger',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        try {
          await deleteEmailRecord(
            token,
            spreadsheet.spreadsheetId,
            activeTabMeta.sheetId,
            record.rowIndex
          );
          setNoticeBanner(`Deleted row ${record.rowIndex} from Google Sheets.`);
          await loadSheetRows(spreadsheet, activeSheetTitle);
        } catch (err) {
          handleApiError(err, 'Failed to delete row from Google Sheets.');
        }
      },
    });
  };

  const handleRequestInitHeaders = () => {
    if (!spreadsheet || !activeTabMeta) return;

    setPendingConfirmation({
      title: `Initialize Row 1 Headers in "${activeSheetTitle}"?`,
      description:
        'This will write the 8 MailLedger column headers into range A1:H1 and freeze row 1 in your Google Sheet.',
      details: [
        { label: 'Spreadsheet', value: spreadsheet.title },
        { label: 'Worksheet Tab', value: activeSheetTitle },
        { label: 'Columns (A1:H1)', value: STANDARD_HEADERS.join(' | ') },
      ],
      confirmLabel: 'Initialize Headers',
      variant: 'primary',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        try {
          await initializeSheetHeaders(
            token,
            spreadsheet.spreadsheetId,
            activeSheetTitle,
            activeTabMeta.sheetId
          );
          setNoticeBanner(`Initialized column headers in "${activeSheetTitle}".`);
          await loadSheetRows(spreadsheet, activeSheetTitle);
        } catch (err) {
          handleApiError(err, 'Failed to initialize column headers.');
        }
      },
    });
  };

  const stats = useMemo(() => {
    let complete = 0;
    let incomplete = 0;
    let conflict = 0;

    for (const r of records) {
      const status = analyzeRecord(r).status;
      if (status === 'complete') complete++;
      else if (status === 'conflict') conflict++;
      else incomplete++;
    }

    return {
      total: records.length,
      complete,
      incomplete,
      conflict,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((record) => {
      const status = analyzeRecord(record).status;
      if (statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        record.label.toLowerCase().includes(query) ||
        record.primaryEmail.toLowerCase().includes(query) ||
        record.altEmail1.toLowerCase().includes(query) ||
        record.altEmail2.toLowerCase().includes(query) ||
        record.recoveryEmail.toLowerCase().includes(query) ||
        record.notes.toLowerCase().includes(query)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const handleHeaderPrimaryCta = () => {
    if (needsAuth) {
      void handleLogin();
    } else if (!spreadsheet) {
      setIsConnectModalOpen(true);
    } else {
      handleOpenAddModal();
    }
  };

  const headerPrimaryLabel = needsAuth
    ? 'Sign in with Google'
    : !spreadsheet
      ? 'Connect Sheet'
      : 'Add Account';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('directory')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            MailLedger
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveView('directory')}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'directory'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Directory
            </button>
            <button
              type="button"
              onClick={() => setActiveView('audit')}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'audit'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Recovery Audit
            </button>
            <button
              type="button"
              onClick={() => setActiveView('setup')}
              className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'setup'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Sheet Setup
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleHeaderPrimaryCta}
              disabled={isLoggingIn}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {!needsAuth && spreadsheet && <Plus className="h-4 w-4" />}
              {isLoggingIn ? 'Signing in…' : headerPrimaryLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {needsAuth ? (
        <main className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8">
          {errorBanner && (
            <div className="mb-8 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-7">
              <div>
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  Google Sheets Sync
                </p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Every primary email paired with two alternatives and one recovery address
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  Organize account identities in a structured 4-email matrix stored directly in your own Google Sheet. Create a new spreadsheet in one click or link an existing sheet.
                </p>
              </div>

              <div className="mt-8 border-t border-slate-200 pt-6">
                <GoogleSignInButton
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  label={isLoggingIn ? 'Signing in with Google…' : 'Sign in with Google'}
                />
                <p className="mt-3 text-xs text-slate-500">
                  Access is used strictly with your permission to read and update your Google Sheets spreadsheets.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Spreadsheet Row Structure
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Each row tracks four distinct email slots plus account context.
                </p>

                <dl className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-medium text-slate-900">
                      1. Primary Email
                    </dt>
                    <dd className="font-mono text-xs text-slate-500">Column C</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-medium text-slate-700">
                      2. Alternative Email 1
                    </dt>
                    <dd className="font-mono text-xs text-slate-500">Column D</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-medium text-slate-700">
                      3. Alternative Email 2
                    </dt>
                    <dd className="font-mono text-xs text-slate-500">Column E</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-medium text-slate-900">
                      4. Recovery Email
                    </dt>
                    <dd className="font-mono text-xs text-slate-500">Column F</dd>
                  </div>
                </dl>
              </div>

              <p className="mt-6 text-xs leading-relaxed text-slate-500">
                Includes instant one-click copy, redundancy checks to catch duplicate recovery emails, and explicit confirmation before any spreadsheet edit or row deletion.
              </p>
            </div>
          </div>
        </main>
      ) : (
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
          {/* Workspace Sidebar */}
          <aside className="w-full shrink-0 space-y-5 lg:w-64">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Signed in as</p>
              <p
                title={user?.email || ''}
                className="mt-1 truncate text-sm font-semibold text-slate-900"
              >
                {user?.displayName || user?.email || 'Google Account'}
              </p>
              {user?.email && (
                <p
                  title={user.email}
                  className="mt-0.5 truncate font-mono text-xs text-slate-500"
                >
                  {user.email}
                </p>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Google Sheet
                </span>
                <button
                  type="button"
                  onClick={() => setIsConnectModalOpen(true)}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  {spreadsheet ? 'Switch' : 'Connect'}
                </button>
              </div>

              {spreadsheet ? (
                <div className="mt-2.5 space-y-3">
                  <div>
                    <p
                      title={spreadsheet.title}
                      className="truncate text-sm font-semibold text-slate-900"
                    >
                      {spreadsheet.title}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                      Tab: {activeSheetTitle}
                    </p>
                  </div>

                  {spreadsheet.sheets.length > 1 && (
                    <div>
                      <label
                        htmlFor="sidebar-tab-select"
                        className="block text-xs font-medium text-slate-500"
                      >
                        Worksheet Tab
                      </label>
                      <select
                        id="sidebar-tab-select"
                        value={activeSheetTitle}
                        onChange={(e) => void handleSelectTab(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {spreadsheet.sheets.map((tab) => (
                          <option key={tab.sheetId} value={tab.title}>
                            {tab.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <a
                    href={spreadsheet.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in Google Sheets
                  </a>
                </div>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  No spreadsheet linked yet. Create a new sheet or paste a sheet URL.
                </p>
              )}
            </div>

            {spreadsheet && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-700">
                  Coverage Summary
                </p>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Total Accounts</dt>
                    <dd className="font-mono font-semibold tabular-nums text-slate-900">
                      {stats.total}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Complete (4/4)</dt>
                    <dd className="font-mono font-semibold tabular-nums text-emerald-700">
                      {stats.complete}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Incomplete</dt>
                    <dd className="font-mono font-semibold tabular-nums text-amber-700">
                      {stats.incomplete}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">Conflicts</dt>
                    <dd className="font-mono font-semibold tabular-nums text-red-700">
                      {stats.conflict}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Mobile section switch */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 md:hidden">
              <button
                type="button"
                onClick={() => setActiveView('directory')}
                className={`flex-1 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeView === 'directory'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600'
                }`}
              >
                Directory
              </button>
              <button
                type="button"
                onClick={() => setActiveView('audit')}
                className={`flex-1 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeView === 'audit'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600'
                }`}
              >
                Audit
              </button>
              <button
                type="button"
                onClick={() => setActiveView('setup')}
                className={`flex-1 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeView === 'setup'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600'
                }`}
              >
                Setup
              </button>
            </div>
          </aside>

          {/* Main Workspace Viewport */}
          <main className="min-w-0 flex-1 space-y-5">
            {errorBanner && (
              <div className="flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {noticeBanner && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <span>{noticeBanner}</span>
                <button
                  type="button"
                  onClick={() => setNoticeBanner(null)}
                  className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {!spreadsheet ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
                <div className="max-w-2xl">
                  <h1 className="text-xl font-bold text-slate-900">
                    Connect a Google Sheet to get started
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Create a dedicated spreadsheet with preformatted columns for 1 primary email, 2 alternative emails, and 1 recovery email, or link an existing spreadsheet.
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 lg:grid-cols-2">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleCreateNewSheet(
                        inlineNewTitle.trim() || 'MailLedger — Email & Recovery Directory'
                      );
                    }}
                    className="space-y-3"
                  >
                    <h2 className="text-sm font-semibold text-slate-900">
                      Option 1 · Create New Spreadsheet
                    </h2>
                    <input
                      type="text"
                      value={inlineNewTitle}
                      onChange={(e) => setInlineNewTitle(e.target.value)}
                      placeholder="Spreadsheet title"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                    <button
                      type="submit"
                      disabled={isSheetBusy}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      {isSheetBusy ? 'Creating Sheet…' : 'Create Google Sheet'}
                    </button>
                  </form>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const id = extractSpreadsheetId(inlineSheetInput);
                      if (!id) {
                        setErrorBanner(
                          'Please paste a valid Google Sheets URL or Spreadsheet ID.'
                        );
                        return;
                      }
                      void connectToSpreadsheet(id);
                    }}
                    className="space-y-3"
                  >
                    <h2 className="text-sm font-semibold text-slate-900">
                      Option 2 · Link Existing Google Sheet
                    </h2>
                    <input
                      type="text"
                      value={inlineSheetInput}
                      onChange={(e) => setInlineSheetInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                    <button
                      type="submit"
                      disabled={isSheetBusy}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <FolderSync className="h-4 w-4" />
                      Open Existing Sheet
                    </button>
                  </form>
                </div>

                {recentSheets.length > 0 && (
                  <div className="mt-6 border-t border-slate-200 pt-6">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recent Spreadsheets
                    </h2>
                    <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {recentSheets.map((item) => (
                        <button
                          key={item.spreadsheetId}
                          type="button"
                          disabled={isSheetBusy}
                          onClick={() =>
                            void connectToSpreadsheet(item.spreadsheetId, item.sheetTitle)
                          }
                          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                              Tab: {item.sheetTitle} · {item.spreadsheetId}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-blue-700">
                            Reconnect
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {!hasStandardHeaders && !isLoadingSheet && (
                  <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="text-sm text-amber-900">
                      <p className="font-semibold">
                        {isSheetEmpty
                          ? `Worksheet "${activeSheetTitle}" is empty`
                          : `Row 1 in "${activeSheetTitle}" does not match MailLedger column headers`}
                      </p>
                      <p className="mt-0.5 text-xs text-amber-800">
                        Initialize Row 1 headers (A1:H1) so Primary, Alternative 1, Alternative 2, and Recovery columns align cleanly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestInitHeaders}
                      className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/60 whitespace-nowrap"
                    >
                      <TableProperties className="h-4 w-4" />
                      Initialize Headers
                    </button>
                  </div>
                )}

                {activeView === 'directory' && (
                  <>
                    {/* Workspace Toolbar */}
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center">
                      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="relative flex-1 sm:max-w-xs">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search any email or label…"
                            aria-label="Search accounts"
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                        </div>

                        <div
                          role="group"
                          aria-label="Filter by completeness"
                          className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
                        >
                          {(
                            [
                              { id: 'all', label: `All (${stats.total})` },
                              { id: 'complete', label: `Complete (${stats.complete})` },
                              { id: 'incomplete', label: `Incomplete (${stats.incomplete})` },
                              { id: 'conflict', label: `Conflicts (${stats.conflict})` },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setStatusFilter(tab.id)}
                              className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                                statusFilter === tab.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRefresh()}
                          disabled={isLoadingSheet}
                          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`}
                          />
                          Sync Sheet
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportRecordsToCsv(
                              filteredRecords,
                              `${spreadsheet.title.replace(/[^a-z0-9-_]+/gi, '_')}_${activeSheetTitle}.csv`
                            )
                          }
                          disabled={filteredRecords.length === 0}
                          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export CSV
                        </button>
                      </div>
                    </div>

                    <DirectoryTable
                      records={filteredRecords}
                      totalCount={records.length}
                      isLoading={isLoadingSheet}
                      onEdit={handleOpenEditModal}
                      onDelete={handleRequestDelete}
                      onAddNew={handleOpenAddModal}
                      onClearFilters={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                      }}
                    />
                  </>
                )}

                {activeView === 'audit' && (
                  <RecoveryAuditView
                    records={records}
                    onEdit={handleOpenEditModal}
                  />
                )}

                {activeView === 'setup' && (
                  <SheetSetupView
                    spreadsheet={spreadsheet}
                    activeSheetTitle={activeSheetTitle}
                    hasStandardHeaders={hasStandardHeaders}
                    isSheetEmpty={isSheetEmpty}
                    onSelectTab={(tab) => void handleSelectTab(tab)}
                    onRequestInitHeaders={handleRequestInitHeaders}
                    onOpenConnectModal={() => setIsConnectModalOpen(true)}
                  />
                )}
              </>
            )}
          </main>
        </div>
      )}

      {/* Modals */}
      <AccountEditorModal
        isOpen={isEditorOpen}
        editingRecord={editingRecord}
        onClose={() => {
          setIsEditorOpen(false);
          setEditingRecord(null);
        }}
        onRequestSave={handleRequestSave}
      />

      <ConnectSheetModal
        isOpen={isConnectModalOpen}
        onClose={() => setIsConnectModalOpen(false)}
        onCreateNew={handleCreateNewSheet}
        onConnectExisting={(id) => connectToSpreadsheet(id)}
        recentSheets={recentSheets}
        isBusy={isSheetBusy}
      />

      <ConfirmationModal
        action={pendingConfirmation}
        onClose={() => setPendingConfirmation(null)}
      />
    </div>
  );
}
