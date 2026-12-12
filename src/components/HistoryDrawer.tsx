import { Clock, FileText, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { SavedMeeting } from '../../shared/types.ts';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  meetings: SavedMeeting[];
  onSelectMeeting: (meeting: SavedMeeting) => void;
  onDeleteMeeting: (id: string) => void;
}

export function HistoryDrawer({
  isOpen,
  onClose,
  meetings,
  onSelectMeeting,
  onDeleteMeeting,
}: HistoryDrawerProps) {
  const [query, setQuery] = useState('');

  if (!isOpen) return null;

  const filtered = meetings.filter((m) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      m.title.toLowerCase().includes(q) ||
      m.summary.tldr.toLowerCase().includes(q) ||
      m.summary.speakers.some((s) => s.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Saved Meeting History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stored locally in your browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-100 p-3 dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search meetings or speakers..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <FileText className="mb-2 h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                {meetings.length === 0 ? 'No saved meetings yet' : 'No matching meetings'}
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Generated catch-up summaries appear here automatically.
              </p>
            </div>
          ) : (
            filtered.map((m) => (
              <div
                key={m.id}
                className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMeeting(m);
                      onClose();
                    }}
                    className="flex-1 text-left"
                  >
                    <h3 className="line-clamp-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {m.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                      <span>• {m.summary.speakers.length} speakers</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                      {m.summary.tldr}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMeeting(m.id)}
                    aria-label="Delete meeting from history"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
