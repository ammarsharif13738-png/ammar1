export interface EmailAccountRecord {
  id: string;
  rowIndex: number; // 1-based row number in the Google Sheet
  label: string;
  primaryEmail: string;
  altEmail1: string;
  altEmail2: string;
  recoveryEmail: string;
  notes: string;
  updatedAt: string;
}

export interface EmailAccountDraft {
  label: string;
  primaryEmail: string;
  altEmail1: string;
  altEmail2: string;
  recoveryEmail: string;
  notes: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabMeta[];
}

export interface RecentSheetBookmark {
  spreadsheetId: string;
  title: string;
  sheetTitle: string;
  spreadsheetUrl: string;
  lastOpenedAt: string;
}

export type RecordHealthStatus = 'complete' | 'incomplete' | 'conflict';

export interface RecordAnalysis {
  status: RecordHealthStatus;
  filledSlots: number;
  issues: string[];
}

export interface ConfirmationAction {
  title: string;
  description: string;
  details: { label: string; value: string }[];
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}
