import {
  AlertTriangle,
  ClipboardPaste,
  FileAudio,
  FileUp,
  Loader2,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ParsedTranscript } from '../../shared/types.ts';
import { formatSeconds, parseTranscriptText } from '../../shared/transcriptParser.ts';
import { extractTextFromTranscriptFile } from '../utils/fileExtractors.ts';
import { SAMPLE_MEETING_TRANSCRIPT } from '../utils/sampleTranscript.ts';

type InputTab = 'upload' | 'media' | 'paste' | 'live';

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface Step1InputProps {
  apiKey: string;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
  onTranscriptReady: (parsed: ParsedTranscript) => void;
}

function getSupportedMeetingUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    const hostname = url.hostname.toLowerCase();
    const isSupportedHost =
      hostname === 'meet.google.com' ||
      hostname === 'teams.microsoft.com' ||
      hostname === 'teams.live.com' ||
      hostname === 'teams.cloud.microsoft' ||
      hostname === 'zoom.us' ||
      hostname.endsWith('.zoom.us') ||
      hostname === 'zoom.com' ||
      hostname.endsWith('.zoom.com') ||
      hostname === 'zoomgov.com' ||
      hostname.endsWith('.zoomgov.com');

    return url.protocol === 'https:' && isSupportedHost ? url.toString() : null;
  } catch {
    return null;
  }
}

export function Step1Input({
  apiKey,
  hasApiKey,
  onOpenApiKeyModal,
  onTranscriptReady,
}: Step1InputProps) {
  const [activeTab, setActiveTab] = useState<InputTab>('upload');
  const [error, setError] = useState<string | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  // Paste state
  const [pastedText, setPastedText] = useState('');

  // Media upload state
  const [mediaConsent, setMediaConsent] = useState(false);

  // Live mode state
  const [liveConsent, setLiveConsent] = useState(false);
  const [isLiveRunning, setIsLiveRunning] = useState(false);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);
  const [liveSpeaker, setLiveSpeaker] = useState('Unknown Speaker');
  const [liveLang, setLiveLang] = useState('en-US');
  const [liveLines, setLiveLines] = useState<string[]>([]);
  const [interimLine, setInterimLine] = useState('');
  const [captureTabAudio, setCaptureTabAudio] = useState(true);
  const [meetingUrl, setMeetingUrl] = useState('');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const liveRunningRef = useRef(false);
  const liveSpeakerRef = useRef(liveSpeaker);
  const liveElapsedRef = useRef(liveElapsedSec);
  const supportedMeetingUrl = getSupportedMeetingUrl(meetingUrl);

  useEffect(() => {
    liveSpeakerRef.current = liveSpeaker;
  }, [liveSpeaker]);

  useEffect(() => {
    liveElapsedRef.current = liveElapsedSec;
  }, [liveElapsedSec]);

  useEffect(() => {
    return () => {
      stopLiveCaptureCleanup();
    };
  }, []);

  const stopLiveCaptureCleanup = () => {
    liveRunningRef.current = false;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setIsLiveRunning(false);
  };

  const handleTranscriptFile = async (file: File) => {
    setError(null);
    setBusyMessage(`Reading ${file.name}...`);
    try {
      const text = await extractTextFromTranscriptFile(file);
      const parsed = parseTranscriptText(text, 'file', file.name);
      if (parsed.segments.length === 0) {
        throw new Error('No readable transcript text found in this file.');
      }
      onTranscriptReady(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse transcript file.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleMediaFile = async (file: File) => {
    setError(null);
    if (!mediaConsent) {
      setError('Please confirm participant consent before uploading and transcribing a recording.');
      return;
    }
    if (!hasApiKey) {
      onOpenApiKeyModal();
      setError('Please configure your Gemini API key first to transcribe audio/video recordings.');
      return;
    }

    setBusyMessage(`Uploading & transcribing ${file.name} with Gemini speaker diarization...`);
    try {
      const form = new FormData();
      form.append('media', file);

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: apiKey ? { 'x-gemini-api-key': apiKey } : undefined,
        body: form,
      });

      const data = (await res.json()) as { rawText?: string; error?: string };
      if (!res.ok || !data.rawText) {
        throw new Error(data.error || 'Transcription failed.');
      }

      const parsed = parseTranscriptText(data.rawText, 'media', file.name);
      if (parsed.segments.length === 0) {
        throw new Error('Gemini returned an empty transcription.');
      }
      onTranscriptReady(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transcribe recording.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleContinuePaste = () => {
    setError(null);
    const parsed = parseTranscriptText(pastedText, 'paste', 'Pasted Transcript');
    if (parsed.segments.length === 0) {
      setError('Please paste a meeting transcript before continuing.');
      return;
    }
    onTranscriptReady(parsed);
  };

  const handleCleanupPasteWithGemini = async () => {
    setError(null);
    if (!pastedText.trim()) {
      setError('Paste some text first to clean it up.');
      return;
    }
    if (!hasApiKey) {
      onOpenApiKeyModal();
      return;
    }

    setBusyMessage('Cleaning up transcript & attributing speakers with Gemini...');
    try {
      const res = await fetch('/api/cleanup-transcript', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({ rawText: pastedText }),
      });
      const data = (await res.json()) as { cleanedText?: string; error?: string };
      if (!res.ok || !data.cleanedText) {
        throw new Error(data.error || 'Cleanup failed.');
      }
      setPastedText(data.cleanedText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcript cleanup failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const startLiveMode = async () => {
    setError(null);
    if (!liveConsent) {
      setError('Please confirm that all meeting participants gave consent before capturing.');
      return;
    }
    if (captureTabAudio && !hasApiKey) {
      onOpenApiKeyModal();
      setError('Add a Gemini API key before starting a bilingual meeting transcription.');
      return;
    }

    const SpeechCtor = (
      window as unknown as {
        SpeechRecognition?: new () => BrowserSpeechRecognition;
        webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor && !captureTabAudio) {
      setError(
        'Your browser does not support Web Speech Recognition. Enable "Capture Tab/Mic Audio for Gemini Transcription" or use Chrome/Edge.'
      );
      return;
    }

    try {
      if (captureTabAudio) {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });
        // Keep only audio tracks if available
        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length === 0) {
          displayStream.getTracks().forEach((t) => t.stop());
          throw new Error('No tab audio track shared. Make sure "Share tab audio" is checked.');
        }
        const audioOnlyStream = new MediaStream(audioTracks);
        mediaStreamRef.current = displayStream;
        recordedChunksRef.current = [];
        const recorder = new MediaRecorder(audioOnlyStream);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      }

      if (SpeechCtor) {
        const recognition = new SpeechCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = liveLang;

        recognition.onresult = (event: SpeechRecognitionEvent) => {
          let interim = '';
          const finalized: string[] = [];
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const transcript = res[0]?.transcript?.trim();
            if (!transcript) continue;
            if (res.isFinal) {
              const ts = formatSeconds(liveElapsedRef.current, 'elapsed');
              finalized.push(`[${ts}] ${liveSpeakerRef.current || 'Unknown Speaker'}: ${transcript}`);
            } else {
              interim += (interim ? ' ' : '') + transcript;
            }
          }
          if (finalized.length > 0) {
            setLiveLines((prev) => [...prev, ...finalized]);
          }
          setInterimLine(interim);
        };

        recognition.onerror = (ev) => {
          if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            setError(`Speech recognition error: ${ev.error}`);
          }
        };

        recognition.onend = () => {
          if (liveRunningRef.current) {
            try {
              recognition.start();
            } catch {
              // Ignore restart errors
            }
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
      }

      liveRunningRef.current = true;
      setIsLiveRunning(true);
      timerRef.current = window.setInterval(() => {
        setLiveElapsedSec((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopLiveCaptureCleanup();
      setError(err instanceof Error ? err.message : 'Unable to start live capture.');
    }
  };

  const stopAndUseLive = async () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true });
        recorder.stop();
      });
    }
    const recordedChunks = [...recordedChunksRef.current];
    stopLiveCaptureCleanup();
    setInterimLine('');

    if (captureTabAudio && recordedChunks.length > 0) {
      setError(null);
      setBusyMessage('Transcribing the meeting audio with Tamil-English language detection...');
      try {
        const blob = new Blob(recordedChunks, { type: 'audio/webm' });
        const form = new FormData();
        form.append('media', new File([blob], 'live-meeting.webm', { type: blob.type }));

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers: apiKey ? { 'x-gemini-api-key': apiKey } : undefined,
          body: form,
        });
        const data = (await res.json()) as { rawText?: string; error?: string };
        if (!res.ok || !data.rawText) {
          throw new Error(data.error || 'Meeting audio transcription failed.');
        }

        const parsed = parseTranscriptText(data.rawText, 'live', 'Live Meeting Capture');
        if (parsed.segments.length === 0) {
          throw new Error('Gemini returned an empty transcription.');
        }
        onTranscriptReady(parsed);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to transcribe the captured meeting.');
      } finally {
        setBusyMessage(null);
      }
      return;
    }

    if (liveLines.length > 0) {
      const combined = liveLines.join('\n');
      const parsed = parseTranscriptText(combined, 'live', 'Live Meeting Capture');
      onTranscriptReady(parsed);
      return;
    }

    setError('No speech or audio was captured yet.');
  };

  const tabs: { id: InputTab; label: string; sub: string; icon: typeof FileUp }[] = [
    { id: 'upload', label: 'Upload Transcript', sub: '.txt, .vtt, .srt, .docx, .pdf', icon: FileUp },
    { id: 'media', label: 'Audio / Video', sub: '.mp3, .wav, .mp4, .m4a', icon: FileAudio },
    { id: 'paste', label: 'Paste Text', sub: 'Zoom, Teams, Meet, notes', icon: ClipboardPaste },
    { id: 'live', label: 'Live Mode', sub: 'Real-time mic / tab capture', icon: Radio },
  ];

  return (
    <div className="space-y-6">
      {/* Privacy Notice Banner */}
      <div className="flex flex-col gap-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 px-4 py-3.5 text-xs text-indigo-950 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
        <div className="flex items-start gap-2.5 sm:items-center">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 sm:mt-0 dark:text-indigo-400" />
          <p>
            <strong>Privacy &amp; Consent:</strong> Meeting data is processed solely to generate your
            catch-up summary and Q&amp;A. Always obtain participant consent before recording or
            transcribing a meeting.
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setError(null);
                setActiveTab(tab.id);
              }}
              className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                active
                  ? 'border-indigo-600 bg-indigo-50/80 shadow-xs dark:border-indigo-500 dark:bg-indigo-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <Icon
                className={`mb-2 h-5 w-5 ${
                  active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {tab.label}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {tab.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* Busy / Error Feedback */}
      {busyMessage && (
        <div className="flex items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          <span>{busyMessage}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tab Content Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {activeTab === 'upload' && (
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Upload a Meeting Transcript
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Supports Zoom, Microsoft Teams, Google Meet, Webex, and Otter exports (
              <code className="font-mono text-xs">.txt</code>,{' '}
              <code className="font-mono text-xs">.vtt</code>,{' '}
              <code className="font-mono text-xs">.srt</code>,{' '}
              <code className="font-mono text-xs">.docx</code>,{' '}
              <code className="font-mono text-xs">.pdf</code>).
            </p>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) void handleTranscriptFile(file);
              }}
              className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-indigo-500"
            >
              <Upload className="mb-3 h-10 w-10 text-indigo-500" />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Click to choose a transcript file or drag &amp; drop here
              </span>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Timestamps and speaker names are parsed automatically
              </span>
              <input
                type="file"
                accept=".txt,.vtt,.srt,.docx,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleTranscriptFile(file);
                }}
              />
            </label>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>Want to test right away without uploading a file?</span>
              <button
                type="button"
                onClick={() => {
                  const parsed = parseTranscriptText(
                    SAMPLE_MEETING_TRANSCRIPT,
                    'paste',
                    'Q3 Launch Readiness Sync (Sample)'
                  );
                  onTranscriptReady(parsed);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-800 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Try Sample Meeting
              </button>
            </div>
          </div>
        )}

        {activeTab === 'media' && (
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Upload Audio or Video Recording
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Upload <code className="font-mono text-xs">.mp3</code>,{' '}
              <code className="font-mono text-xs">.wav</code>,{' '}
              <code className="font-mono text-xs">.mp4</code>, or{' '}
              <code className="font-mono text-xs">.m4a</code>. Gemini will transcribe the recording
              with timestamps and speaker identification.
            </p>

            <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <input
                type="checkbox"
                checked={mediaConsent}
                onChange={(e) => setMediaConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                I confirm that all participants in this recording consented to transcription and
                AI summarization.
              </span>
            </label>

            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800/40">
              <FileAudio className="mb-3 h-10 w-10 text-indigo-500" />
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Select recording (.mp3, .wav, .mp4, .m4a)
              </span>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Up to 200 MB • Temporary file is deleted right after transcription
              </span>
              <input
                type="file"
                accept=".mp3,.wav,.mp4,.m4a,.webm,.ogg,audio/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleMediaFile(file);
                }}
              />
            </label>
          </div>
        )}

        {activeTab === 'paste' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Paste Meeting Transcript
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  Paste chat logs, captions, or raw transcript text from any platform.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPastedText(SAMPLE_MEETING_TRANSCRIPT)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Load Sample Meeting
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyMessage)}
                  onClick={() => void handleCleanupPasteWithGemini()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Clean Up with Gemini
                </button>
              </div>
            </div>

            <textarea
              rows={11}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={`Example:\n[10:00:10] Priya: Good morning everyone!\n[10:02:15] Rahul: Backend API latency dropped to 145ms...\n[10:15:30] Arjun: Let's discuss the October 18 launch date.`}
              className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 outline-hidden focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
            />

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleContinuePaste}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
              >
                Parse Transcript &amp; Continue
              </button>
            </div>
          </div>
        )}

        {activeTab === 'live' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Live Meeting Capture
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  Join in your browser, share the meeting tab, and transcribe the recording when you finish.
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Elapsed: {formatSeconds(liveElapsedSec, 'elapsed')}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/50">
              <label
                htmlFor="meeting-link"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Google Meet, Microsoft Teams, or Zoom link
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <input
                  id="meeting-link"
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                {supportedMeetingUrl && (
                  <a
                    href={supportedMeetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Open meeting
                  </a>
                )}
              </div>
              {meetingUrl.trim() && !supportedMeetingUrl ? (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  Enter a valid HTTPS Google Meet, Teams, or Zoom meeting link.
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Join the call yourself, return here, then start listening and share the meeting
                  browser tab with its audio enabled.
                </p>
              )}
            </div>

            <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <input
                type="checkbox"
                checked={liveConsent}
                onChange={(e) => setLiveConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-indigo-600"
              />
              <span>
                <strong>Consent Reminder:</strong> Inform everyone on the call and obtain permission
                before enabling live transcription or tab audio capture.
              </span>
            </label>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Current Speaker Label
                </label>
                <input
                  type="text"
                  value={liveSpeaker}
                  onChange={(e) => setLiveSpeaker(e.target.value)}
                  placeholder="e.g. Priya or Unknown Speaker"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Speech Recognition Language
                </label>
                <select
                  value={liveLang}
                  onChange={(e) => setLiveLang(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="en-US">English (US)</option>
                  <option value="en-IN">English (India)</option>
                  <option value="ta-IN">Tamil (ta-IN)</option>
                  <option value="hi-IN">Hindi (hi-IN)</option>
                  <option value="es-ES">Spanish (es-ES)</option>
                  <option value="fr-FR">French (fr-FR)</option>
                  <option value="de-DE">German (de-DE)</option>
                  <option value="ja-JP">Japanese (ja-JP)</option>
                </select>
              </div>

              <div className="flex items-end">
                <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={captureTabAudio}
                    disabled={isLiveRunning}
                    onChange={(e) => setCaptureTabAudio(e.target.checked)}
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                  <span>Record shared tab audio for bilingual transcription</span>
                </label>
              </div>
            </div>

            {/* Live Transcript Box */}
            <div className="mt-4 h-52 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
              {liveLines.length === 0 && !interimLine ? (
                <p className="text-slate-400">
                  {captureTabAudio
                    ? 'The meeting tab audio will be transcribed in Tamil and English when you finish.'
                    : 'Live transcript lines will appear here when you click Start Listening.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {liveLines.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                  {interimLine && (
                    <div className="italic text-indigo-600 dark:text-indigo-400">
                      [{formatSeconds(liveElapsedSec, 'elapsed')}] {liveSpeaker}: {interimLine}...
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {!isLiveRunning ? (
                  <button
                    type="button"
                    onClick={() => void startLiveMode()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                  >
                    <Mic className="h-4 w-4" />
                    Start Listening
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveCaptureCleanup}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-500"
                  >
                    <MicOff className="h-4 w-4" />
                    Pause Capture
                  </button>
                )}

                {liveLines.length > 0 && !isLiveRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      setLiveLines([]);
                      setLiveElapsedSec(0);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={liveLines.length === 0 && !isLiveRunning}
                onClick={() => void stopAndUseLive()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 hover:bg-indigo-500"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Finish &amp; Continue to Time Filter
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
