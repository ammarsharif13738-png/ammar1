import { EmailAccountDraft, EmailAccountRecord, RecordAnalysis } from '../types/emailLedger';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && EMAIL_REGEX.test(trimmed);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function analyzeRecord(
  record: Pick<
    EmailAccountRecord | EmailAccountDraft,
    'primaryEmail' | 'altEmail1' | 'altEmail2' | 'recoveryEmail'
  >
): RecordAnalysis {
  const slots = [
    { name: 'Primary email', value: record.primaryEmail.trim() },
    { name: 'Alternative email 1', value: record.altEmail1.trim() },
    { name: 'Alternative email 2', value: record.altEmail2.trim() },
    { name: 'Recovery email', value: record.recoveryEmail.trim() },
  ];

  const filledSlots = slots.filter((s) => s.value.length > 0).length;
  const issues: string[] = [];

  for (const slot of slots) {
    if (!slot.value) {
      issues.push(`Missing ${slot.name.toLowerCase()}`);
    } else if (!isValidEmail(slot.value)) {
      issues.push(`${slot.name} format looks invalid`);
    }
  }

  const normalizedPrimary = normalizeEmail(record.primaryEmail);
  const normalizedAlt1 = normalizeEmail(record.altEmail1);
  const normalizedAlt2 = normalizeEmail(record.altEmail2);
  const normalizedRecovery = normalizeEmail(record.recoveryEmail);

  let hasConflict = false;

  if (normalizedPrimary && normalizedRecovery && normalizedPrimary === normalizedRecovery) {
    issues.push('Recovery email matches primary email');
    hasConflict = true;
  }

  const seen = new Map<string, string>();
  for (const slot of slots) {
    const norm = normalizeEmail(slot.value);
    if (!norm) continue;
    const existing = seen.get(norm);
    if (existing) {
      if (
        !(existing === 'Primary email' && slot.name === 'Recovery email')
      ) {
        issues.push(`${slot.name} duplicates ${existing.toLowerCase()}`);
      }
      hasConflict = true;
    } else {
      seen.set(norm, slot.name);
    }
  }

  const hasInvalid = slots.some((s) => s.value.length > 0 && !isValidEmail(s.value));
  if (hasInvalid) {
    hasConflict = true;
  }

  // Also flag if recovery email is identical to either alternative? Actually using an alt as recovery is sometimes intentional,
  // but duplicating within the 4 slots weakens redundancy, so flagging duplicate is helpful.
  const status = hasConflict
    ? 'conflict'
    : filledSlots === 4 && issues.length === 0
      ? 'complete'
      : 'incomplete';

  return {
    status,
    filledSlots,
    issues,
  };
}

export function validateDraftForSave(draft: EmailAccountDraft): string | null {
  if (!draft.primaryEmail.trim()) {
    return 'Primary email is required.';
  }
  if (!isValidEmail(draft.primaryEmail)) {
    return 'Primary email must be a valid email address.';
  }
  if (draft.altEmail1.trim() && !isValidEmail(draft.altEmail1)) {
    return 'Alternative email 1 must be a valid email address.';
  }
  if (draft.altEmail2.trim() && !isValidEmail(draft.altEmail2)) {
    return 'Alternative email 2 must be a valid email address.';
  }
  if (draft.recoveryEmail.trim() && !isValidEmail(draft.recoveryEmail)) {
    return 'Recovery email must be a valid email address.';
  }
  return null;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportRecordsToCsv(records: EmailAccountRecord[], filename: string): void {
  const headers = [
    'Record ID',
    'Account Label',
    'Primary Email',
    'Alternative Email 1',
    'Alternative Email 2',
    'Recovery Email',
    'Notes',
    'Updated At',
  ];

  const rows = records.map((r) => [
    r.id,
    r.label,
    r.primaryEmail,
    r.altEmail1,
    r.altEmail2,
    r.recoveryEmail,
    r.notes,
    r.updatedAt,
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell ?? '')).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
