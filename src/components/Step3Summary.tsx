import {
  ArrowLeft,
  AtSign,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Hash,
  HelpCircle,
  ListTodo,
  Loader2,
  Mail,
  MessageSquareText,
  Plus,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import type {
  CatchUpPreferences,
  ChatMessage,
  MeetingSummary,
  ParsedTranscript,
} from '../../shared/types.ts';
import { computeEffectiveRange, formatSeconds } from '../../shared/transcriptParser.ts';
import {
  getSpeakerAvatarClass,
  getSpeakerBarClass,
  getSpeakerInitials,
} from '../utils/colors.ts';
import {
  exportSummaryAsDocx,
  exportSummaryAsPdf,
  summaryToPlainText,
} from '../utils/exportSummary.ts';

interface Step3SummaryProps {
  summary: MeetingSummary;
  parsed: ParsedTranscript;
  preferences: CatchUpPreferences;
  chatHistory: ChatMessage[];
  onSendFollowUp: (question: string) => Promise<void>;
  isAskingFollowUp: boolean;
  onBackToStep2: () => void;
  onStartNewMeeting: () => void;
}

export function Step3Summary({
  summary,
  parsed,
  preferences,
  chatHistory,
  onSendFollowUp,
  isAskingFollowUp,
  onBackToStep2,
  onStartNewMeeting,
}: Step3SummaryProps) {
  const [copied, setCopied] = useState(false);
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    summary.conversationFlow.forEach((_, idx) => {
      init[idx] = idx < 2; // Expand first 2 topics by default
    });
    return init;
  });
  const [questionDraft, setQuestionDraft] = useState('');

  const effectiveRange = computeEffectiveRange(parsed, preferences);
  const windowLabel = parsed.hasTimestamps
    ? `${formatSeconds(effectiveRange.startSeconds, parsed.timestampMode)} – ${formatSeconds(effectiveRange.endSeconds, parsed.timestampMode)}`
    : 'Full Meeting';

  const maxSpeakerSeconds = Math.max(
    1,
    ...summary.speakers.map((s) => s.speakingTimeSeconds || 0)
  );

  const handleCopy = async () => {
    const text = summaryToPlainText(summary, windowLabel);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEmail = () => {
    const subject = encodeURIComponent(`MeetCatchUp Summary: ${summary.meetingTitle}`);
    const body = encodeURIComponent(summaryToPlainText(summary, windowLabel).slice(0, 1800));
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const toggleAllTopics = (open: boolean) => {
    const next: Record<number, boolean> = {};
    summary.conversationFlow.forEach((_, i) => {
      next[i] = open;
    });
    setExpandedTopics(next);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = questionDraft.trim();
    if (!q || isAskingFollowUp) return;
    setQuestionDraft('');
    await onSendFollowUp(q);
  };

  const suggestedQuestions = [
    summary.speakers[0]
      ? `What were ${summary.speakers[0].name}'s main points?`
      : 'Who spoke the most?',
    'What deadlines or dates were mentioned?',
    'Were there any disagreements or open risks?',
  ];

  return (
    <div className="space-y-6">
      {/* Top Action & Export Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                Window: {windowLabel}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Summary: {summary.summaryLanguage} (Detected: {summary.detectedLanguage})
              </span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {summary.meetingTitle || 'Meeting Catch-Up Summary'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void exportSummaryAsPdf(summary, windowLabel)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-rose-500" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => void exportSummaryAsDocx(summary, windowLabel)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileText className="h-3.5 w-3.5 text-blue-500" />
              DOCX
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleEmail}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Mail className="h-3.5 w-3.5 text-indigo-500" />
              Email
            </button>
            <button
              type="button"
              onClick={onBackToStep2}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Time Filter
            </button>
            <button
              type="button"
              onClick={onStartNewMeeting}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
        </div>
      </div>

      {/* Context So Far */}
      {summary.contextSoFar && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-5 py-3.5 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span className="mr-2 font-semibold uppercase tracking-wide text-xs text-amber-700 dark:text-amber-300">
            Context so far:
          </span>
          {summary.contextSoFar}
        </div>
      )}

      {/* Section 1: Quick Summary (TL;DR) */}
      <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/50 p-6 shadow-xs dark:border-indigo-500/30 dark:from-indigo-950/30 dark:via-slate-900 dark:to-violet-950/20">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Quick Summary (TL;DR)
          </h2>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          {summary.tldr}
        </p>
      </section>

      {/* Section 8: Anything That Mentions Me */}
      {(preferences.userName.trim() || summary.mentionsOfUser.length > 0) && (
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5 shadow-xs dark:border-violet-500/30 dark:bg-violet-500/10">
          <div className="flex items-center gap-2">
            <AtSign className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Anything That Mentions {preferences.userName.trim() || 'You'}
            </h2>
          </div>
          {summary.mentionsOfUser.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              No direct mentions or tasks assigned to &ldquo;{preferences.userName}&rdquo; were
              found in this missed window.
            </p>
          ) : (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {summary.mentionsOfUser.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-violet-200/80 bg-white p-3.5 dark:border-violet-500/30 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-violet-700 dark:text-violet-300">
                      {m.speaker}
                    </span>
                    <span className="rounded-md bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-medium text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">
                      {m.type} • {m.timestamp || 'unclear'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">{m.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 2: Speaker-wise Summary */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Speaker-wise Breakdown ({summary.speakers.length})
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {summary.speakers.map((speaker, idx) => {
            const pctWidth = speaker.speakingTimeSeconds
              ? Math.max(8, Math.round((speaker.speakingTimeSeconds / maxSpeakerSeconds) * 100))
              : 25;

            return (
              <div
                key={`${speaker.name}-${idx}`}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ring-inset ${getSpeakerAvatarClass(
                        speaker.name
                      )}`}
                    >
                      {getSpeakerInitials(speaker.name)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {speaker.name}
                      </h3>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        Speaking time: {speaker.speakingTimeFormatted}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Speaking proportion bar */}
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${getSpeakerBarClass(speaker.name)}`}
                    style={{ width: `${pctWidth}%` }}
                  />
                </div>

                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {speaker.points.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-slate-400">
                        Key Points
                      </div>
                      <ul className="list-disc space-y-1 pl-4">
                        {speaker.points.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {speaker.opinions.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-indigo-500">
                        Opinions &amp; Stance
                      </div>
                      <ul className="list-disc space-y-1 pl-4">
                        {speaker.opinions.map((op, i) => (
                          <li key={i}>{op}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {speaker.questions.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-amber-600 dark:text-amber-400">
                        Questions Raised
                      </div>
                      <ul className="list-disc space-y-1 pl-4">
                        {speaker.questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {speaker.commitments.length > 0 && (
                    <div>
                      <div className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-emerald-600 dark:text-emerald-400">
                        Commitments
                      </div>
                      <ul className="list-disc space-y-1 pl-4">
                        {speaker.commitments.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Conversation Flow (Expandable Timeline) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Conversation Flow (Timeline by Topic)
            </h2>
          </div>
          {summary.conversationFlow.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => toggleAllTopics(true)}
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Expand all
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() => toggleAllTopics(false)}
                className="font-medium text-slate-500 hover:underline dark:text-slate-400"
              >
                Collapse all
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {summary.conversationFlow.map((topic, idx) => {
            const isOpen = Boolean(expandedTopics[idx]);
            return (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedTopics((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {topic.startTime} – {topic.endTime}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {topic.topic}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {topic.entries.length} events
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-200/80 px-4 py-3.5 dark:border-slate-800">
                    <p className="text-sm text-slate-700 dark:text-slate-300">{topic.summary}</p>

                    {topic.interactions.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {topic.interactions.map((inter, i) => (
                          <div
                            key={i}
                            className="rounded-lg bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                          >
                            ↔ {inter}
                          </div>
                        ))}
                      </div>
                    )}

                    {topic.entries.length > 0 && (
                      <div className="mt-3 space-y-2 border-l-2 border-indigo-200 pl-3.5 dark:border-indigo-500/30">
                        {topic.entries.map((entry, j) => (
                          <div key={j} className="text-xs text-slate-700 dark:text-slate-300">
                            <span className="mr-2 font-mono text-[11px] text-slate-400">
                              {entry.timestamp}
                            </span>
                            <span
                              className={`mr-1.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${getSpeakerAvatarClass(
                                entry.speaker
                              )}`}
                            >
                              {entry.speaker}
                            </span>
                            <span>{entry.summary}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Sections 4 & 5: Key Decisions + Action Items */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Key Decisions</h2>
          </div>
          {summary.keyDecisions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No final decisions were explicitly agreed in this window.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {summary.keyDecisions.map((d, i) => (
                <li
                  key={i}
                  className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/10"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {d.decision}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-medium">Agreed by:</span>
                    {d.agreedBy.length > 0 ? (
                      d.agreedBy.map((p, k) => (
                        <span
                          key={k}
                          className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
                        >
                          {p}
                        </span>
                      ))
                    ) : (
                      <span>unclear</span>
                    )}
                    {d.timestamp && (
                      <span className="ml-auto font-mono text-slate-400">{d.timestamp}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <ListTodo className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Action Items</h2>
          </div>
          {summary.actionItems.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No action items were assigned in this window.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {summary.actionItems.map((item, i) => (
                <li
                  key={i}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {item.task}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-md px-2 py-0.5 font-semibold ring-1 ring-inset ${getSpeakerAvatarClass(
                        item.owner || 'Unknown Speaker'
                      )}`}
                    >
                      Owner: {item.owner || 'unclear'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      <CalendarClock className="h-3 w-3" />
                      {item.deadline || 'No deadline mentioned'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Sections 6 & 7: Open Questions + Important Numbers, Dates & Links */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Open Questions &amp; Unresolved Issues
            </h2>
          </div>
          {summary.openQuestions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No unresolved questions noted.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {summary.openQuestions.map((q, i) => (
                <li
                  key={i}
                  className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3.5 text-sm dark:border-amber-500/20 dark:bg-amber-500/10"
                >
                  <div className="font-medium text-slate-900 dark:text-white">{q.question}</div>
                  <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    Raised by <strong>{q.raisedBy || 'Unknown Speaker'}</strong> • Status:{' '}
                    {q.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Hash className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Important Numbers, Dates &amp; Links
            </h2>
          </div>
          {summary.importantDetails.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No specific figures, dates, or links mentioned.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {summary.importantDetails.map((d, i) => {
                const isUrl = /^https?:\/\//i.test(d.value.trim());
                return (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-cyan-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300">
                          {d.category}
                        </span>
                        {isUrl ? (
                          <a
                            href={d.value.trim()}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {d.value}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {d.value}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {d.context}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Ask Follow-Up Chat Box */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Ask Follow-Up Questions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grounded strictly in the meeting transcript — Gemini will never invent details.
            </p>
          </div>
        </div>

        {/* Suggested Prompts */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestedQuestions.map((sq, i) => (
            <button
              key={i}
              type="button"
              onClick={() => void onSendFollowUp(sq)}
              disabled={isAskingFollowUp}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {sq}
            </button>
          ))}
        </div>

        {/* Chat Thread */}
        {chatHistory.length > 0 && (
          <div className="mt-4 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Transcript Evidence
                      </div>
                      {msg.citations.map((c, ci) => (
                        <div
                          key={ci}
                          className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                            {c.timestamp ? `[${c.timestamp}] ` : ''}
                            {c.speaker ? `${c.speaker}: ` : ''}
                          </span>
                          &ldquo;{c.quote}&rdquo;
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={(e) => void handleAsk(e)} className="mt-4 flex gap-2">
          <input
            type="text"
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            placeholder='Ask e.g. "What did Rahul say about the budget?"'
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={isAskingFollowUp || !questionDraft.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAskingFollowUp ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Ask
          </button>
        </form>
      </section>
    </div>
  );
}
