import {
  EmailAccountDraft,
  EmailAccountRecord,
  SpreadsheetMeta,
} from '../types/emailLedger';

const SHEETS_BASE_URL = 'https://sheets.googleapis.com/v4/spreadsheets';

export const STANDARD_HEADERS = [
  'Record ID',
  'Account Label',
  'Primary Email',
  'Alternative Email 1',
  'Alternative Email 2',
  'Recovery Email',
  'Notes',
  'Updated At',
] as const;

export class SheetsApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function quoteSheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Google Sheets request failed (${res.status})`;
    try {
      const errorBody = await res.json();
      if (errorBody?.error?.message) {
        message = errorBody.error.message;
      }
    } catch {
      // Ignore JSON parse errors on error payloads
    }
    throw new SheetsApiError(message, res.status);
  }

  return (await res.json()) as T;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const fields = encodeURIComponent(
    'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index,gridProperties.rowCount)'
  );
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number };
      };
    }>;
  }>(`${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? `Sheet ${idx + 1}`,
      index: s.properties?.index ?? idx,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
    })),
  };
}

export async function createEmailLedgerSpreadsheet(
  accessToken: string,
  spreadsheetTitle = 'MailLedger — Email & Recovery Directory'
): Promise<{ meta: SpreadsheetMeta; defaultSheetTitle: string; defaultSheetId: number }> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number };
      };
    }>;
  }>(SHEETS_BASE_URL, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: spreadsheetTitle,
      },
      sheets: [
        {
          properties: {
            title: 'Accounts',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const firstSheet = created.sheets?.[0]?.properties;
  const sheetId = firstSheet?.sheetId ?? 0;
  const sheetTitle = firstSheet?.title ?? 'Accounts';

  await initializeSheetHeaders(accessToken, spreadsheetId, sheetTitle, sheetId);

  const meta: SpreadsheetMeta = {
    spreadsheetId,
    title: created.properties?.title || spreadsheetTitle,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: [
      {
        sheetId,
        title: sheetTitle,
        index: 0,
        rowCount: firstSheet?.gridProperties?.rowCount ?? 1000,
      },
    ],
  };

  return { meta, defaultSheetTitle: sheetTitle, defaultSheetId: sheetId };
}

export async function initializeSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  sheetId: number
): Promise<void> {
  const range = encodeURIComponent(`${quoteSheetName(sheetTitle)}!A1:H1`);
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: `${quoteSheetName(sheetTitle)}!A1:H1`,
        majorDimension: 'ROWS',
        values: [[...STANDARD_HEADERS]],
      }),
    }
  );

  // Format header row & freeze first row for spreadsheet clarity
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: {
                sheetId,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: 8,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.94, green: 0.96, blue: 0.98 },
                  textFormat: { bold: true },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat.bold)',
            },
          },
        ],
      }),
    }
  );
}

export interface SheetReadResult {
  records: EmailAccountRecord[];
  hasStandardHeaders: boolean;
  isSheetEmpty: boolean;
  rawHeaderRow: string[];
}

function generateRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ML-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  }
  return `ML-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
}

export async function readEmailRecords(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<SheetReadResult> {
  const range = encodeURIComponent(`${quoteSheetName(sheetTitle)}!A1:H1000`);
  const data = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken
  );

  const rows = data.values ?? [];
  if (rows.length === 0) {
    return {
      records: [],
      hasStandardHeaders: false,
      isSheetEmpty: true,
      rawHeaderRow: [],
    };
  }

  const firstRow = rows[0].map((cell) => (cell ?? '').trim());
  const normalizedFirst = firstRow.map((h) => h.toLowerCase());
  const looksLikeHeader =
    normalizedFirst.includes('primary email') ||
    normalizedFirst.includes('recovery email') ||
    normalizedFirst.includes('record id') ||
    (normalizedFirst[0] === 'record id' && normalizedFirst[2] === 'primary email');

  const dataStartIndex = looksLikeHeader ? 1 : 0;
  const records: EmailAccountRecord[] = [];

  for (let i = dataStartIndex; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const joined = row.map((c) => (c ?? '').trim()).join('');
    if (!joined) continue;

    records.push({
      id: (row[0] ?? '').trim() || `ROW-${i + 1}`,
      rowIndex: i + 1, // 1-based row number in Google Sheet
      label: (row[1] ?? '').trim(),
      primaryEmail: (row[2] ?? '').trim(),
      altEmail1: (row[3] ?? '').trim(),
      altEmail2: (row[4] ?? '').trim(),
      recoveryEmail: (row[5] ?? '').trim(),
      notes: (row[6] ?? '').trim(),
      updatedAt: (row[7] ?? '').trim(),
    });
  }

  return {
    records,
    hasStandardHeaders: looksLikeHeader,
    isSheetEmpty: false,
    rawHeaderRow: firstRow,
  };
}

export async function appendEmailRecord(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  draft: EmailAccountDraft
): Promise<void> {
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const values = [
    [
      generateRecordId(),
      draft.label.trim(),
      draft.primaryEmail.trim(),
      draft.altEmail1.trim(),
      draft.altEmail2.trim(),
      draft.recoveryEmail.trim(),
      draft.notes.trim(),
      now,
    ],
  ];

  const range = encodeURIComponent(`${quoteSheetName(sheetTitle)}!A:H`);
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values,
      }),
    }
  );
}

export async function updateEmailRecord(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  existingId: string,
  rowIndex: number,
  draft: EmailAccountDraft
): Promise<void> {
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const rangeStr = `${quoteSheetName(sheetTitle)}!A${rowIndex}:H${rowIndex}`;
  const encodedRange = encodeURIComponent(rangeStr);

  const values = [
    [
      existingId || generateRecordId(),
      draft.label.trim(),
      draft.primaryEmail.trim(),
      draft.altEmail1.trim(),
      draft.altEmail2.trim(),
      draft.recoveryEmail.trim(),
      draft.notes.trim(),
      now,
    ],
  ];

  await sheetsFetch(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}/values/${encodedRange}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: rangeStr,
        majorDimension: 'ROWS',
        values,
      }),
    }
  );
}

export async function deleteEmailRecord(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowIndex: number
): Promise<void> {
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowIndex - 1,
                endIndex: rowIndex,
              },
            },
          },
        ],
      }),
    }
  );
}
