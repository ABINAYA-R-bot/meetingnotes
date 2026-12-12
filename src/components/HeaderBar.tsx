import {
  Clock,
  History,
  KeyRound,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';

interface HeaderBarProps {
  currentStep: 1 | 2 | 3;
  canGoStep2: boolean;
  canGoStep3: boolean;
  onSelectStep: (step: 1 | 2 | 3) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  historyCount: number;
  onOpenHistory: () => void;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
  onDeleteAllData: () => void;
}

export function HeaderBar({
  currentStep,
  canGoStep2,
  canGoStep3,
  onSelectStep,
  theme,
  onToggleTheme,
  historyCount,
  onOpenHistory,
  hasApiKey,
  onOpenApiKeyModal,
  onDeleteAllData,
}: HeaderBarProps) {
  const steps: { id: 1 | 2 | 3; label: string; enabled: boolean }[] = [
    { id: 1, label: 'Add meeting', enabled: true },
    { id: 2, label: 'Choose window', enabled: canGoStep2 },
    { id: 3, label: 'Your notes', enabled: canGoStep3 },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#fbfaf7]/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectStep(1)}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
          aria-label="MeetCatchUp home"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#24463b] text-[#f5f2e9] shadow-sm">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                MeetCatchUp
              </span>
            </div>
            <p className="text-[10px] font-medium tracking-[0.12em] text-slate-500 uppercase dark:text-slate-400">
              Meeting notes, in context
            </p>
          </div>
        </button>

        <nav
          aria-label="Catch-up steps"
          className="order-3 flex w-full items-center justify-center gap-1 sm:order-2 sm:w-auto"
        >
          {steps.map((item) => {
            const isActive = currentStep === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.enabled}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => item.enabled && onSelectStep(item.id)}
                className={`group inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-[#24463b] text-white shadow-sm'
                    : item.enabled
                      ? 'text-slate-600 hover:bg-stone-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                      : 'cursor-not-allowed text-slate-400 dark:text-slate-600'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : item.enabled
                        ? 'bg-stone-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        : 'bg-stone-100 text-slate-400 dark:bg-slate-900 dark:text-slate-600'
                  }`}
                >
                  0{item.id}
                </span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="order-2 flex items-center gap-2 sm:order-3">
          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title="Configure Gemini API Key"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              hasApiKey
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-amber-300 bg-amber-50/80 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{hasApiKey ? 'API Ready' : 'Set API Key'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">History</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/30 dark:text-indigo-200">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg border border-stone-200 bg-white/80 p-1.5 text-slate-600 transition hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onDeleteAllData}
            title="Delete all locally stored meeting data and API key"
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Delete my data</span>
          </button>
        </div>
      </div>
    </header>
  );
}
