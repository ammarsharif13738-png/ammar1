import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface EmailCellProps {
  email: string;
  slotLabel: string;
  emphasize?: boolean;
}

export const EmailCell: React.FC<EmailCellProps> = ({
  email,
  slotLabel,
  emphasize = false,
}) => {
  const [copied, setCopied] = useState(false);
  const trimmed = email.trim();

  if (!trimmed) {
    return (
      <span className="font-mono text-xs text-slate-400">
        — Not set
      </span>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard write may fail if document is not focused
    }
  };

  return (
    <div className="group/cell flex items-center justify-between gap-2 min-w-0">
      <span
        title={trimmed}
        className={`truncate font-mono text-xs ${
          emphasize ? 'font-medium text-slate-900' : 'text-slate-700'
        }`}
      >
        {trimmed}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        title={copied ? 'Copied' : `Copy ${slotLabel}`}
        aria-label={`Copy ${slotLabel}: ${trimmed}`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-70 transition-all hover:bg-slate-100 hover:text-slate-700 group-hover/cell:opacity-100 focus-visible:opacity-100"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
};
