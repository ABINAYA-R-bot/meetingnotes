import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Globe,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CatchUpPreferences, FilterMode, ParsedTranscript, SummaryLength } from '../../shared/types.ts';
import {
  computeEffectiveRange,
  formatSeconds,
  parseTimestampToSeconds,
  splitByTimeRange,
} from '../../shared/transcriptParser.ts';
import { getSpeakerAvatarClass } from '../utils/colors.ts';

interface Step2TimeAndPrefsProps {
  parsed: ParsedTranscript;
  preferences: CatchUpPreferences;
  onChangePreferences: (next: CatchUpPreferences) => void;
  onBack: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
  progress: { stage: string; percent: number; detail?: string } | null;
  error: string | null;
}

const LANGUAGES = [
  'Auto (Same as meeting)',
  'English',
  'Tamil',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Arabic',
  'Portuguese',
  'Chinese (Simplified)',
];

export function Step2TimeAndPrefs({
  parsed,
  preferences,
  onChangePreferences,
  onBack,
  onGenerate,
  isGenerating,
  progress,
  error,
}: Step2TimeAndPrefsProps) {
  const [showPreview, setShowPreview] = useState(false);
  const [startText, setStartText] = useState(() =>
    formatSeconds(preferences.rangeStartSeconds, parsed.timestampMode)
  );
  const [endText, setEndText] = useState(() =>
    formatSeconds(preferences.rangeEndSeconds, parsed.timestampMode)
  );

  const effective = useMemo(
    () => computeEffectiveRange(parsed, preferences),
    [parsed, preferences]
  );

  const split = useMemo(
    () => splitByTimeRange(parsed, effective.startSeconds, effective.endSeconds),
    [parsed, effective.startSeconds, effective.endSeconds]
  );

  const applyStartText = (val: string) => {
    setStartText(val);
    const parsedTime = parseTimestampToSeconds(val);
    if (parsedTime) {
      // Handle HH:MM when transcript uses clock mode (parseTimestampToSeconds defaults HH:MM to MM:SS unless >= 7h)
      let sec = parsedTime.seconds;
      if (parsed.timestampMode === 'clock' && !parsedTime.isClock && /^\d{1,2}:\d{2}$/.test(val.trim())) {
        const [h, m] = val.trim().split(':').map(Number);
        sec = h * 3600 + m * 60;
      }
      onChangePreferences({
        ...preferences,
        filterMode: 'range',
        rangeStartSeconds: Math.max(parsed.minSeconds, Math.min(sec, parsed.maxSeconds)),
      });
    }
  };

  const applyEndText = (val: string) => {
    setEndText(val);
    const parsedTime = parseTimestampToSeconds(val);
    if (parsedTime) {
      let sec = parsedTime.seconds;
      if (parsed.timestampMode === 'clock' && !parsedTime.isClock && /^\d{1,2}:\d{2}$/.test(val.trim())) {
        const [h, m] = val.trim().split(':').map(Number);
        sec = h * 3600 + m * 60;
      }
      onChangePreferences({
        ...preferences,
        filterMode: 'range',
        rangeEndSeconds: Math.max(parsed.minSeconds, Math.min(sec, parsed.maxSeconds)),
      });
    }
  };

  const filterModes: { id: FilterMode; label: string; desc: string }[] = [
    { id: 'joined_late', label: 'I Joined Late', desc: 'Missed the first N minutes' },
    { id: 'range', label: 'Specific Time Range', desc: 'E.g. 10:15 to 10:40' },
    { id: 'left_early', label: 'I Left Early', desc: 'Missed the last N minutes' },
    { id: 'full', label: 'Full Meeting', desc: 'Summarize everything' },
  ];

  const lengthOptions: { id: SummaryLength; label: string; desc: string }[] = [
    { id: 'brief', label: 'Brief', desc: 'Fast 3-sentence TL;DR & top bullets' },
    { id: 'detailed', label: 'Detailed', desc: 'Balanced breakdown & opinions' },
    { id: 'full', label: 'Full Notes', desc: 'Comprehensive meeting record' },
  ];

  return (
    <div className="space-y-6">
      {/* Meeting Overview Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
              Loaded Transcript
            </span>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">
              {parsed.sourceName || 'Meeting Transcript'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Input
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-slate-400" />
            {parsed.hasTimestamps
              ? `${formatSeconds(parsed.minSeconds, parsed.timestampMode)} – ${formatSeconds(parsed.maxSeconds, parsed.timestampMode)}`
              : 'No timestamps detected'}
          </span>
          <span>• {parsed.segments.length} segments</span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4 text-slate-400" />
            {parsed.detectedSpeakers.length} speakers detected:
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {parsed.detectedSpeakers.map((sp) => (
            <span
              key={sp}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${getSpeakerAvatarClass(sp)}`}
            >
              {sp}
            </span>
          ))}
        </div>
      </div>

      {/* Time Filter Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Which part of the meeting did you miss?
          </h3>
        </div>

        {!parsed.hasTimestamps && (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            No timestamps were detected in this transcript, so the full meeting will be summarized.
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {filterModes.map((m) => {
            const active = preferences.filterMode === m.id;
            const disabled = !parsed.hasTimestamps && m.id !== 'full';
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onChangePreferences({ ...preferences, filterMode: m.id })}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-500/15'
                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40'
                } ${disabled ? 'cursor-not-allowed opacity-45' : ''}`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{m.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{m.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Mode Specific Controls */}
        {parsed.hasTimestamps && preferences.filterMode === 'joined_late' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              How many minutes late did you join?
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {[5, 10, 15, 25, 30, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onChangePreferences({ ...preferences, lateMinutes: mins })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    preferences.lateMinutes === mins
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                  }`}
                >
                  {mins} min
                </button>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={preferences.lateMinutes}
                  onChange={(e) =>
                    onChangePreferences({
                      ...preferences,
                      lateMinutes: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <span className="text-xs text-slate-500">minutes</span>
              </div>
            </div>
          </div>
        )}

        {parsed.hasTimestamps && preferences.filterMode === 'left_early' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              How many minutes before the end did you leave?
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {[5, 10, 15, 25, 30, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onChangePreferences({ ...preferences, earlyMinutes: mins })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    preferences.earlyMinutes === mins
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                  }`}
                >
                  {mins} min
                </button>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={preferences.earlyMinutes}
                  onChange={(e) =>
                    onChangePreferences({
                      ...preferences,
                      earlyMinutes: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <span className="text-xs text-slate-500">minutes</span>
              </div>
            </div>
          </div>
        )}

        {parsed.hasTimestamps && preferences.filterMode === 'range' && (
          <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Missed From ({parsed.timestampMode === 'clock' ? 'e.g. 10:15' : 'e.g. 05:00'})
                </label>
                <input
                  type="text"
                  value={startText}
                  onChange={(e) => applyStartText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="range"
                  min={parsed.minSeconds}
                  max={parsed.maxSeconds}
                  value={preferences.rangeStartSeconds}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    const nextEnd = Math.max(nextStart, preferences.rangeEndSeconds);
                    setStartText(formatSeconds(nextStart, parsed.timestampMode));
                    setEndText(formatSeconds(nextEnd, parsed.timestampMode));
                    onChangePreferences({
                      ...preferences,
                      rangeStartSeconds: nextStart,
                      rangeEndSeconds: nextEnd,
                    });
                  }}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Missed Until ({parsed.timestampMode === 'clock' ? 'e.g. 10:40' : 'e.g. 25:00'})
                </label>
                <input
                  type="text"
                  value={endText}
                  onChange={(e) => applyEndText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="range"
                  min={parsed.minSeconds}
                  max={parsed.maxSeconds}
                  value={preferences.rangeEndSeconds}
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    const nextStart = Math.min(preferences.rangeStartSeconds, nextEnd);
                    setStartText(formatSeconds(nextStart, parsed.timestampMode));
                    setEndText(formatSeconds(nextEnd, parsed.timestampMode));
                    onChangePreferences({
                      ...preferences,
                      rangeStartSeconds: nextStart,
                      rangeEndSeconds: nextEnd,
                    });
                  }}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>
        )}

        {/* Filter Summary Preview Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <div className="text-slate-700 dark:text-slate-300">
            Selected window:{' '}
            <strong className="font-mono text-indigo-700 dark:text-indigo-300">
              {parsed.hasTimestamps
                ? `${formatSeconds(effective.startSeconds, parsed.timestampMode)} → ${formatSeconds(effective.endSeconds, parsed.timestampMode)}`
                : 'Full Transcript'}
            </strong>{' '}
            • <strong>{split.targetSegments.length}</strong> lines to summarize
            {split.beforeSegments.length > 0 && (
              <span>
                {' '}
                • <strong>{split.beforeSegments.length}</strong> earlier lines for &ldquo;Context so
                far&rdquo;
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            {showPreview ? 'Hide preview' : 'Preview lines'}
          </button>
        </div>

        {showPreview && (
          <div className="mt-3 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-950">
            {split.targetSegments.length === 0 ? (
              <p className="text-rose-500">No lines fall in this range.</p>
            ) : (
              split.targetSegments.map((seg) => (
                <div key={seg.id} className="text-slate-700 dark:text-slate-300">
                  <span className="text-slate-400">
                    [{seg.timestampLabel || formatSeconds(seg.startSeconds || 0, parsed.timestampMode)}]
                  </span>{' '}
                  <strong className="text-indigo-700 dark:text-indigo-300">{seg.speaker}:</strong>{' '}
                  {seg.text}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Preferences Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Catch-Up Preferences
          </h3>
        </div>

        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {/* Your Name */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
              Your Name (for mentions &amp; tasks)
            </label>
            <input
              type="text"
              value={preferences.userName}
              onChange={(e) => onChangePreferences({ ...preferences, userName: e.target.value })}
              placeholder="e.g. Abinaya"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {parsed.detectedSpeakers.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {parsed.detectedSpeakers
                  .filter((s) => !s.toLowerCase().includes('unknown'))
                  .slice(0, 5)
                  .map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onChangePreferences({ ...preferences, userName: sp })}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-400"
                    >
                      {sp}
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Summary Length */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Summary Depth
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {lengthOptions.map((opt) => {
                const active = preferences.summaryLength === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.desc}
                    onClick={() =>
                      onChangePreferences({ ...preferences, summaryLength: opt.id })
                    }
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {lengthOptions.find((o) => o.id === preferences.summaryLength)?.desc}
            </p>
          </div>

          {/* Language */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <Globe className="h-3.5 w-3.5 text-indigo-500" />
              Output Language
            </label>
            <select
              value={preferences.targetLanguage}
              onChange={(e) =>
                onChangePreferences({ ...preferences, targetLanguage: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Progress / Error / Generate Button */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isGenerating && progress && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
          <div className="flex items-center justify-between text-sm font-semibold text-indigo-900 dark:text-indigo-200">
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {progress.stage}
            </span>
            <span className="font-mono text-xs">{progress.percent}%</span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-indigo-200/70 dark:bg-indigo-950">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-300"
              style={{ width: `${Math.max(5, progress.percent)}%` }}
            />
          </div>
          {progress.detail && (
            <p className="mt-1.5 text-xs text-indigo-700 dark:text-indigo-300">{progress.detail}</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          disabled={isGenerating || split.targetSegments.length === 0}
          onClick={onGenerate}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating Catch-Up...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate Catch-Up Summary
            </>
          )}
        </button>
      </div>
    </div>
  );
}
