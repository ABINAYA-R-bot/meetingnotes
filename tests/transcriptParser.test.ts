import { describe, expect, it } from 'vitest';
import {
  chunkSegments,
  computeEffectiveRange,
  computeSpeakerDurations,
  parseTimestampToSeconds,
  parseTranscriptText,
  splitByTimeRange,
} from '../shared/transcriptParser.ts';
import type { CatchUpPreferences } from '../shared/types.ts';

describe('parseTranscriptText', () => {
  it('rejects timestamps with out-of-range minute, second, or meridiem values', () => {
    expect(parseTimestampToSeconds('00:60')).toBeNull();
    expect(parseTimestampToSeconds('01:02:60')).toBeNull();
    expect(parseTimestampToSeconds('13:00 PM')).toBeNull();
    expect(parseTimestampToSeconds('12:45 AM')).toEqual({ seconds: 2700, isClock: true });
  });

  it('ignores subtitle cues whose end precedes their start', () => {
    const parsed = parseTranscriptText(
      '00:00:20.000 --> 00:00:10.000\n<v Priya>This cue is invalid.</v>',
      'file',
      'invalid.vtt'
    );
    expect(parsed.segments).toHaveLength(0);
  });

  it('parses WebVTT with <v Speaker> tags', () => {
    const vtt = `WEBVTT

00:00:05.000 --> 00:00:12.000
<v Priya>Hello team, welcome to the standup.</v>

00:00:12.500 --> 00:00:25.000
<v Arjun>We shipped the new cache layer yesterday.</v>`;

    const parsed = parseTranscriptText(vtt, 'file', 'standup.vtt');
    expect(parsed.hasTimestamps).toBe(true);
    expect(parsed.segments).toHaveLength(2);
    expect(parsed.segments[0].speaker).toBe('Priya');
    expect(parsed.segments[0].startSeconds).toBe(5);
    expect(parsed.segments[1].speaker).toBe('Arjun');
    expect(parsed.detectedSpeakers).toEqual(['Priya', 'Arjun']);
  });

  it('parses SRT subtitles with inline speakers', () => {
    const srt = `1
00:01:00,000 --> 00:01:15,000
Rahul: Budget is $12,000.

2
00:01:16,000 --> 00:01:30,000
Meera: Looks good to me.`;

    const parsed = parseTranscriptText(srt, 'file', 'meeting.srt');
    expect(parsed.segments).toHaveLength(2);
    expect(parsed.segments[0].speaker).toBe('Rahul');
    expect(parsed.segments[0].startSeconds).toBe(60);
    expect(parsed.segments[1].speaker).toBe('Meera');
  });

  it('parses bracketed clock timestamps and filters missed ranges', () => {
    const raw = `[10:00:00] Priya: Opening remarks.
[10:15:00] Arjun: Let us discuss launch date.
[10:25:00] Rahul: Budget looks tight.
[10:42:00] Meera: Closing notes.`;

    const parsed = parseTranscriptText(raw, 'paste');
    expect(parsed.hasTimestamps).toBe(true);
    expect(parsed.timestampMode).toBe('clock');

    const prefs: CatchUpPreferences = {
      filterMode: 'range',
      rangeStartSeconds: 10 * 3600 + 15 * 60,
      rangeEndSeconds: 10 * 3600 + 30 * 60,
      lateMinutes: 15,
      earlyMinutes: 15,
      userName: '',
      summaryLength: 'detailed',
      targetLanguage: 'Auto',
    };

    const { startSeconds, endSeconds } = computeEffectiveRange(parsed, prefs);
    const { beforeSegments, targetSegments, afterSegments } = splitByTimeRange(
      parsed,
      startSeconds,
      endSeconds
    );

    expect(beforeSegments.map((s) => s.speaker)).toEqual(['Priya']);
    expect(targetSegments.map((s) => s.speaker)).toEqual(['Arjun', 'Rahul']);
    expect(afterSegments.map((s) => s.speaker)).toEqual(['Meera']);
  });

  it('handles joined_late mode accurately', () => {
    const raw = `[10:00:00] Priya: Intro
[10:10:00] Arjun: Core topic
[10:26:00] Meera: After join`;

    const parsed = parseTranscriptText(raw, 'paste');
    const prefs: CatchUpPreferences = {
      filterMode: 'joined_late',
      rangeStartSeconds: 0,
      rangeEndSeconds: 0,
      lateMinutes: 25,
      earlyMinutes: 10,
      userName: '',
      summaryLength: 'brief',
      targetLanguage: 'Auto',
    };

    const { startSeconds, endSeconds } = computeEffectiveRange(parsed, prefs);
    const { targetSegments, afterSegments } = splitByTimeRange(parsed, startSeconds, endSeconds);
    expect(targetSegments).toHaveLength(2);
    expect(afterSegments).toHaveLength(1);
  });

  it('labels unattributed lines as Unknown Speaker and chunks long transcripts', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `Unattributed line number ${i} discussing roadmap items.`);
    const parsed = parseTranscriptText(lines.join('\n'), 'paste');
    expect(parsed.segments[0].speaker).toBe('Unknown Speaker');

    const chunks = chunkSegments(parsed.segments, parsed.timestampMode, 400);
    expect(chunks.length).toBeGreaterThan(2);
    const flattenedCount = chunks.reduce((sum, c) => sum + c.length, 0);
    expect(flattenedCount).toBeGreaterThanOrEqual(parsed.segments.length);
    for (const chunk of chunks) {
      const totalChars = chunk.map((s) => s.text.length).reduce((a, b) => a + b, 0);
      expect(totalChars).toBeLessThanOrEqual(420);
    }
  });

  it('computes speaker durations', () => {
    const vtt = `WEBVTT

00:00:00.000 --> 00:00:30.000
<v Priya>Thirty seconds of speaking.</v>

00:00:30.000 --> 00:00:45.000
<v Arjun>Fifteen seconds of speaking.</v>`;
    const parsed = parseTranscriptText(vtt, 'file');
    const durations = computeSpeakerDurations(parsed.segments, parsed.hasTimestamps);
    expect(durations['Priya'].seconds).toBe(30);
    expect(durations['Arjun'].seconds).toBe(15);
  });
});
