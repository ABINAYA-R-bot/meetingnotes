import { KeyRound, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentKey: string;
  hasServerKey: boolean;
  onSaveKey: (key: string) => void;
}

export function ApiKeyModal({
  isOpen,
  onClose,
  currentKey,
  hasServerKey,
  onSaveKey,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(currentKey);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(currentKey);
    inputRef.current?.focus();
  }, [currentKey, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-key-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="api-key-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Gemini API Configuration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Powers transcription, speaker cleanup, and summaries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key settings"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {hasServerKey && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              A server-side <code className="font-mono">GEMINI_API_KEY</code> is already configured in{' '}
              <code className="font-mono">.env</code>. You can optionally override it below.
            </span>
          </div>
        )}

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Gemini API Key
          </label>
          <input
            ref={inputRef}
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="AIza..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Stored only in your browser&apos;s local storage and cleared immediately if you click{' '}
            <strong>Delete my data</strong>.
          </p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveKey(draft);
              onClose();
            }}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Save Key
          </button>
        </div>
      </div>
    </div>
  );
}
