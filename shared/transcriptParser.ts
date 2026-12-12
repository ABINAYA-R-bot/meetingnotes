import type {
  CatchUpPreferences,
  ParsedTranscript,
  SourceType,
  TimestampMode,
  TranscriptSegment,
} from './types.ts';

function makeId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Parse a timestamp string into seconds.
 * Supports:
 * - HH:MM:SS(.ms|,ms)
 * - MM:SS(.ms|,ms)
 * - HH:MM (AM/PM optional)
 */
export function parseTimestampToSeconds(raw: string): { seconds: number; isClock: boolean } | null {
  const cleaned = raw.trim().replace(',', '.');
  const ampmMatch = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hours = Number(ampmMatch[1]);
    const mins = Number(ampmMatch[2]);
    const secs = ampmMatch[3] ? Number(ampmMatch[3]) : 0;
    if (hours < 1 || hours > 12 || mins > 59 || secs > 59) return null;
    const meridiem = ampmMatch[4].toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    return { seconds: hours * 3600 + mins * 60 + secs, isClock: true };
  }

  const hmsMatch = cleaned.match(/^(\d{1,2}):(\d{2}):(\d{2})(?:\.\d+)?$/);
  if (hmsMatch) {
    const a = Number(hmsMatch[1]);
    const b = Number(hmsMatch[2]);
    const c = Number(hmsMatch[3]);
    if (b > 59 || c > 59) return null;
    // Heuristic: if hours >= 7 and hours <= 23 and not starting at 00, could be clock or elapsed;
    // treat 00:xx:xx as elapsed by default.
    const isClock = a >= 7 && a <= 23;
    return { seconds: a * 3600 + b * 60 + c, isClock };
  }

  const msMatch = cleaned.match(/^(\d{1,2}):(\d{2})(?:\.\d+)?$/);
  if (msMatch) {
    const a = Number(msMatch[1]);
    const b = Number(msMatch[2]);
    if (b > 59) return null;
    // e.g. 10:15 could be 10:15 clock or 10m15s elapsed; treat >= 60? b is < 60.
    // Default to elapsed MM:SS unless paired with AM/PM or clock context.
    return { seconds: a * 60 + b, isClock: false };
  }

  return null;
}

export function formatSeconds(totalSeconds: number, mode: TimestampMode = 'elapsed'): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (mode === 'clock') {
    const displayHrs = hrs % 24;
    return secs === 0 && hrs > 0
      ? `${pad(displayHrs)}:${pad(mins)}`
      : `${pad(displayHrs)}:${pad(mins)}:${pad(secs)}`;
  }

  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatDurationHuman(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins < 60) {
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

function cleanSpeakerName(name: string): string {
  const trimmed = name.trim().replace(/^\[|\]$/g, '').replace(/^\(|\)$/g, '').trim();
  if (!trimmed) return 'Unknown Speaker';
  if (/^(unknown|speaker\s*\?|unidentified)$/i.test(trimmed)) return 'Unknown Speaker';
  return trimmed;
}

function stripVttTags(text: string): { speaker?: string; text: string } {
  const voiceMatch = text.match(/<v\s+([^>]+)>([\s\S]*?)(?:<\/v>|$)/i);
  if (voiceMatch) {
    const speaker = cleanSpeakerName(voiceMatch[1]);
    const cleaned = voiceMatch[2].replace(/<[^>]+>/g, '').trim();
    return { speaker, text: cleaned };
  }
  return { text: text.replace(/<[^>]+>/g, '').trim() };
}

function extractInlineSpeaker(text: string): { speaker?: string; text: string } {
  // Match "Speaker Name: message" where speaker name is reasonably short (<= 50 chars, no URLs)
  const match = text.match(/^([A-Za-z0-9][A-Za-z0-9 .,'_-]{0,45}):\s+([\s\S]+)$/);
  if (match && !/^https?$/i.test(match[1])) {
    return { speaker: cleanSpeakerName(match[1]), text: match[2].trim() };
  }
  return { text: text.trim() };
}

export function parseVttOrSrt(
  rawText: string,
  sourceType: SourceType = 'file',
  sourceName?: string
): ParsedTranscript {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const segments: TranscriptSegment[] = [];
  let hasClockHint = false;

  const cueRegex =
    /(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE')) {
      continue;
    }

    const timeLineIndex = lines.findIndex((l) => cueRegex.test(l));
    if (timeLineIndex === -1) continue;

    const timeMatch = lines[timeLineIndex].match(cueRegex);
    if (!timeMatch) continue;

    const startParsed = parseTimestampToSeconds(timeMatch[1]);
    const endParsed = parseTimestampToSeconds(timeMatch[2]);
    if (!startParsed || !endParsed || endParsed.seconds < startParsed.seconds) continue;
    if (startParsed.isClock) hasClockHint = true;

    const bodyRaw = lines.slice(timeLineIndex + 1).join(' ').trim();
    if (!bodyRaw) continue;

    const vttStripped = stripVttTags(bodyRaw);
    let speaker = vttStripped.speaker;
    let bodyText = vttStripped.text;

    if (!speaker) {
      const inline = extractInlineSpeaker(bodyText);
      speaker = inline.speaker;
      bodyText = inline.text;
    }

    if (!bodyText) continue;

    segments.push({
      id: makeId('seg', segments.length),
      speaker: speaker || 'Unknown Speaker',
      text: bodyText,
      startSeconds: startParsed.seconds,
      endSeconds: endParsed?.seconds,
      timestampLabel: formatSeconds(startParsed.seconds, hasClockHint ? 'clock' : 'elapsed'),
    });
  }

  return finalizeParsedTranscript(segments, rawText, hasClockHint ? 'clock' : 'elapsed', sourceType, sourceName);
}

export function parseTranscriptText(
  rawText: string,
  sourceType: SourceType = 'paste',
  sourceName?: string
): ParsedTranscript {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      segments: [],
      rawText,
      hasTimestamps: false,
      timestampMode: 'none',
      minSeconds: 0,
      maxSeconds: 0,
      detectedSpeakers: [],
      sourceType,
      sourceName,
    };
  }

  // Detect VTT or SRT
  if (
    /^WEBVTT/i.test(trimmed) ||
    /\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}\s*-->\s*\d{1,2}:\d{2}/.test(trimmed)
  ) {
    return parseVttOrSrt(trimmed, sourceType, sourceName);
  }

  const lines = trimmed.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const segments: TranscriptSegment[] = [];
  let clockCount = 0;
  let elapsedCount = 0;

  // Patterns for plain text transcripts:
  // 1) [10:15:02] Priya: text   OR   [00:15:02] Priya: text   OR  (10:15 AM) Priya: text
  const bracketTimeSpeaker =
    /^[\[(](\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)[\])]\s*([A-Za-z0-9][A-Za-z0-9 .,'_-]{0,45})?:\s*(.+)$/i;
  // 2) 10:15:02 Priya: text   OR   10:15 AM Priya: text
  const leadingTimeSpeaker =
    /^(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\s+(?:-\s*)?([A-Za-z0-9][A-Za-z0-9 .,'_-]{0,45})?:\s*(.+)$/i;
  // 3) Priya (10:15): text  OR  Priya [10:15 AM]: text
  const speakerParenTime =
    /^([A-Za-z0-9][A-Za-z0-9 .,'_-]{0,45})\s*[\[(](\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)[\])]\s*:?\s*(.+)$/i;
  // 4) Header line: "Priya - 10:15 AM" or "Priya  10:15" (Otter / Meet / Teams copy-paste)
  const headerSpeakerTime =
    /^([A-Za-z0-9][A-Za-z0-9 .,'_-]{0,45})\s+(?:[-–|]\s*)?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\s*$/i;
  // 5) Timestamp-only line: [10:15] or 10:15:02
  const timeOnlyLine = /^[\[(]?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)[\])]?$/i;

  let pendingSpeaker: string | null = null;
  let pendingTime: { seconds: number; isClock: boolean; label: string } | null = null;
  let sawBlankLine = false;

  const pushSegment = (
    speaker: string,
    text: string,
    timeInfo: { seconds: number; isClock: boolean; label: string } | null
  ) => {
    const cleanText = text.trim();
    if (!cleanText) return;
    sawBlankLine = false;
    if (timeInfo) {
      if (timeInfo.isClock) clockCount++;
      else elapsedCount++;
    }
    segments.push({
      id: makeId('seg', segments.length),
      speaker: cleanSpeakerName(speaker),
      text: cleanText,
      startSeconds: timeInfo?.seconds,
      timestampLabel: timeInfo?.label,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      sawBlankLine = true;
      continue;
    }

    let m = line.match(bracketTimeSpeaker);
    if (m) {
      const t = parseTimestampToSeconds(m[1]);
      if (t) {
        pushSegment(m[2] || 'Unknown Speaker', m[3], {
          seconds: t.seconds,
          isClock: t.isClock,
          label: m[1].trim(),
        });
        pendingSpeaker = null;
        pendingTime = null;
        continue;
      }
    }

    m = line.match(leadingTimeSpeaker);
    if (m) {
      const t = parseTimestampToSeconds(m[1]);
      if (t) {
        pushSegment(m[2] || 'Unknown Speaker', m[3], {
          seconds: t.seconds,
          isClock: t.isClock,
          label: m[1].trim(),
        });
        pendingSpeaker = null;
        pendingTime = null;
        continue;
      }
    }

    m = line.match(speakerParenTime);
    if (m) {
      const t = parseTimestampToSeconds(m[2]);
      if (t) {
        pushSegment(m[1], m[3], {
          seconds: t.seconds,
          isClock: t.isClock,
          label: m[2].trim(),
        });
        pendingSpeaker = null;
        pendingTime = null;
        continue;
      }
    }

    m = line.match(headerSpeakerTime);
    if (m) {
      const t = parseTimestampToSeconds(m[2]);
      if (t) {
        pendingSpeaker = cleanSpeakerName(m[1]);
        pendingTime = { seconds: t.seconds, isClock: t.isClock, label: m[2].trim() };
        continue;
      }
    }

    m = line.match(timeOnlyLine);
    if (m) {
      const t = parseTimestampToSeconds(m[1]);
      if (t) {
        pendingTime = { seconds: t.seconds, isClock: t.isClock, label: m[1].trim() };
        continue;
      }
    }

    const inline = extractInlineSpeaker(line);
    if (inline.speaker) {
      pushSegment(inline.speaker, inline.text, pendingTime);
      pendingSpeaker = inline.speaker;
      pendingTime = null;
      continue;
    }

    // Continuation or unattributed text
    if (pendingSpeaker && pendingTime) {
      pushSegment(pendingSpeaker, line, pendingTime);
      pendingTime = null;
      sawBlankLine = false;
    } else if (
      segments.length > 0 &&
      !pendingTime &&
      !sawBlankLine &&
      segments[segments.length - 1].text.length < 400
    ) {
      // Append to previous segment if it looks like a wrapped line of the same speaker
      const last = segments[segments.length - 1];
      last.text = `${last.text} ${line}`;
    } else {
      pushSegment('Unknown Speaker', line, pendingTime);
      pendingTime = null;
      sawBlankLine = false;
    }
  }

  // Decide timestampMode
  const timedSegments = segments.filter((s) => typeof s.startSeconds === 'number');
  let timestampMode: TimestampMode = 'none';
  if (timedSegments.length > 0) {
    timestampMode = clockCount > elapsedCount ? 'clock' : 'elapsed';
    // Check if timestamps look like wall-clock HH:MM (e.g. 10:15 .. 10:55 where first > 420s? Actually 10:15 as MM:SS is 615s, as HH:MM is 36900s).
    // If all timestamps are MM:SS and monotonic within 0..3600, keep elapsed unless AM/PM or HH:MM:SS >= 07:00:00 was used.
  }

  return finalizeParsedTranscript(segments, rawText, timestampMode, sourceType, sourceName);
}

function finalizeParsedTranscript(
  segments: TranscriptSegment[],
  rawText: string,
  timestampMode: TimestampMode,
  sourceType: SourceType,
  sourceName?: string
): ParsedTranscript {
  const timed = segments.filter((s) => typeof s.startSeconds === 'number');
  const hasTimestamps = timed.length > 0;

  let minSeconds = 0;
  let maxSeconds = 0;
  if (hasTimestamps) {
    minSeconds = Math.min(...timed.map((s) => s.startSeconds!));
    maxSeconds = Math.max(...timed.map((s) => s.endSeconds ?? s.startSeconds!));
    // Fill missing endSeconds using next segment start (capped at 45s) or word count estimate
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (typeof seg.startSeconds === 'number' && typeof seg.endSeconds !== 'number') {
        const next = segments.slice(i + 1).find((n) => typeof n.startSeconds === 'number');
        const wordEst = Math.max(3, Math.round((seg.text.split(/\s+/).length / 145) * 60));
        if (next && next.startSeconds! >= seg.startSeconds) {
          seg.endSeconds = Math.min(next.startSeconds!, seg.startSeconds + Math.max(wordEst, 15));
        } else {
          seg.endSeconds = seg.startSeconds + wordEst;
        }
        if (seg.endSeconds > maxSeconds) maxSeconds = seg.endSeconds;
      }
    }
  }

  const speakerSet = new Set<string>();
  for (const s of segments) {
    speakerSet.add(s.speaker || 'Unknown Speaker');
  }

  return {
    segments,
    rawText,
    hasTimestamps,
    timestampMode: hasTimestamps ? timestampMode : 'none',
    minSeconds,
    maxSeconds,
    detectedSpeakers: Array.from(speakerSet),
    sourceType,
    sourceName,
  };
}

export function computeEffectiveRange(
  parsed: ParsedTranscript,
  prefs: CatchUpPreferences
): { startSeconds: number; endSeconds: number } {
  const { minSeconds, maxSeconds, hasTimestamps } = parsed;
  if (!hasTimestamps) {
    return { startSeconds: 0, endSeconds: 0 };
  }

  switch (prefs.filterMode) {
    case 'full':
      return { startSeconds: minSeconds, endSeconds: maxSeconds };
    case 'joined_late': {
      const end = Math.min(maxSeconds, minSeconds + Math.max(1, prefs.lateMinutes) * 60);
      return { startSeconds: minSeconds, endSeconds: end };
    }
    case 'left_early': {
      const start = Math.max(minSeconds, maxSeconds - Math.max(1, prefs.earlyMinutes) * 60);
      return { startSeconds: start, endSeconds: maxSeconds };
    }
    case 'range': {
      const start = Math.max(minSeconds, Math.min(prefs.rangeStartSeconds, maxSeconds));
      const end = Math.max(start, Math.min(prefs.rangeEndSeconds, maxSeconds));
      return { startSeconds: start, endSeconds: end };
    }
  }
}

export function splitByTimeRange(
  parsed: ParsedTranscript,
  startSeconds: number,
  endSeconds: number
): {
  beforeSegments: TranscriptSegment[];
  targetSegments: TranscriptSegment[];
  afterSegments: TranscriptSegment[];
} {
  if (!parsed.hasTimestamps) {
    return { beforeSegments: [], targetSegments: parsed.segments, afterSegments: [] };
  }

  const beforeSegments: TranscriptSegment[] = [];
  const targetSegments: TranscriptSegment[] = [];
  const afterSegments: TranscriptSegment[] = [];

  for (const seg of parsed.segments) {
    if (typeof seg.startSeconds !== 'number') {
      targetSegments.push(seg);
      continue;
    }
    if (seg.startSeconds < startSeconds) {
      beforeSegments.push(seg);
    } else if (seg.startSeconds > endSeconds) {
      afterSegments.push(seg);
    } else {
      targetSegments.push(seg);
    }
  }

  return { beforeSegments, targetSegments, afterSegments };
}

export function computeSpeakerDurations(
  segments: TranscriptSegment[],
  hasTimestamps: boolean
): Record<string, { seconds: number; estimated: boolean }> {
  const totals: Record<string, { seconds: number; estimated: boolean }> = {};

  for (const seg of segments) {
    const speaker = seg.speaker || 'Unknown Speaker';
    if (!totals[speaker]) {
      totals[speaker] = { seconds: 0, estimated: !hasTimestamps };
    }

    if (hasTimestamps && typeof seg.startSeconds === 'number' && typeof seg.endSeconds === 'number') {
      const dur = Math.max(1, seg.endSeconds - seg.startSeconds);
      totals[speaker].seconds += dur;
    } else {
      // ~140 words per minute speaking rate fallback
      const words = seg.text.trim().split(/\s+/).filter(Boolean).length;
      const est = Math.max(2, Math.round((words / 140) * 60));
      totals[speaker].seconds += est;
      totals[speaker].estimated = true;
    }
  }

  return totals;
}

export function formatSegmentsForPrompt(
  segments: TranscriptSegment[],
  mode: TimestampMode
): string {
  return segments
    .map((s) => {
      const ts =
        s.timestampLabel ||
        (typeof s.startSeconds === 'number' ? formatSeconds(s.startSeconds, mode) : '');
      return ts ? `[${ts}] ${s.speaker}: ${s.text}` : `${s.speaker}: ${s.text}`;
    })
    .join('\n');
}

export function chunkSegments(
  segments: TranscriptSegment[],
  mode: TimestampMode,
  maxCharsPerChunk = 14000
): TranscriptSegment[][] {
  if (segments.length === 0) return [];

  // Pre-split any oversized individual segment so chunks strictly respect maxCharsPerChunk
  const normalized: TranscriptSegment[] = [];
  for (const seg of segments) {
    const fullLineLen = formatSegmentsForPrompt([seg], mode).length + 1;
    if (fullLineLen <= maxCharsPerChunk) {
      normalized.push(seg);
      continue;
    }
    const maxBody = Math.max(120, maxCharsPerChunk - 60);
    const words = seg.text.split(/\s+/);
    let buf = '';
    let part = 0;
    for (const w of words) {
      if (buf && buf.length + w.length + 1 > maxBody) {
        normalized.push({ ...seg, id: `${seg.id}-p${part++}`, text: buf });
        buf = w;
      } else {
        buf = buf ? `${buf} ${w}` : w;
      }
    }
    if (buf) {
      normalized.push({ ...seg, id: `${seg.id}-p${part}`, text: buf });
    }
  }

  const chunks: TranscriptSegment[][] = [];
  let current: TranscriptSegment[] = [];
  let currentChars = 0;

  for (const seg of normalized) {
    const lineLen = formatSegmentsForPrompt([seg], mode).length + 1;
    if (current.length > 0 && currentChars + lineLen > maxCharsPerChunk) {
      chunks.push(current);
      current = [seg];
      currentChars = lineLen;
    } else {
      current.push(seg);
      currentChars += lineLen;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}
