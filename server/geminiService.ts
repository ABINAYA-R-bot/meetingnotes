import { GoogleGenAI, Type } from '@google/genai';
import fs from 'node:fs';
import type {
  CatchUpPreferences,
  ChatCitation,
  ChatMessage,
  MeetingSummary,
  ParsedTranscript,
  TranscriptSegment,
} from '../shared/types.ts';
import {
  chunkSegments,
  computeEffectiveRange,
  computeSpeakerDurations,
  formatDurationHuman,
  formatSeconds,
  formatSegmentsForPrompt,
  splitByTimeRange,
} from '../shared/transcriptParser.ts';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SUMMARY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedLanguage: { type: Type.STRING },
    summaryLanguage: { type: Type.STRING },
    meetingTitle: { type: Type.STRING },
    tldr: { type: Type.STRING },
    speakers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          speakingTimeFormatted: { type: Type.STRING },
          points: { type: Type.ARRAY, items: { type: Type.STRING } },
          opinions: { type: Type.ARRAY, items: { type: Type.STRING } },
          questions: { type: Type.ARRAY, items: { type: Type.STRING } },
          commitments: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['name', 'speakingTimeFormatted', 'points', 'opinions', 'questions', 'commitments'],
      },
    },
    conversationFlow: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          startTime: { type: Type.STRING },
          endTime: { type: Type.STRING },
          summary: { type: Type.STRING },
          interactions: { type: Type.ARRAY, items: { type: Type.STRING } },
          entries: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                timestamp: { type: Type.STRING },
                speaker: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['timestamp', 'speaker', 'summary'],
            },
          },
        },
        required: ['topic', 'startTime', 'endTime', 'summary', 'interactions', 'entries'],
      },
    },
    keyDecisions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          decision: { type: Type.STRING },
          agreedBy: { type: Type.ARRAY, items: { type: Type.STRING } },
          timestamp: { type: Type.STRING },
        },
        required: ['decision', 'agreedBy'],
      },
    },
    actionItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task: { type: Type.STRING },
          owner: { type: Type.STRING },
          deadline: { type: Type.STRING },
          timestamp: { type: Type.STRING },
        },
        required: ['task', 'owner', 'deadline'],
      },
    },
    openQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          raisedBy: { type: Type.STRING },
          status: { type: Type.STRING },
        },
        required: ['question', 'raisedBy', 'status'],
      },
    },
    importantDetails: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          value: { type: Type.STRING },
          context: { type: Type.STRING },
        },
        required: ['category', 'value', 'context'],
      },
    },
    mentionsOfUser: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          speaker: { type: Type.STRING },
          type: { type: Type.STRING },
          excerpt: { type: Type.STRING },
        },
        required: ['timestamp', 'speaker', 'type', 'excerpt'],
      },
    },
  },
  required: [
    'detectedLanguage',
    'summaryLanguage',
    'meetingTitle',
    'tldr',
    'speakers',
    'conversationFlow',
    'keyDecisions',
    'actionItems',
    'openQuestions',
    'importantDetails',
    'mentionsOfUser',
  ],
};

const TRANSCRIPTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedLanguage: { type: Type.STRING },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          startTime: { type: Type.STRING },
          endTime: { type: Type.STRING },
          speaker: { type: Type.STRING },
          text: { type: Type.STRING },
        },
        required: ['startTime', 'speaker', 'text'],
      },
    },
  },
  required: ['detectedLanguage', 'segments'],
};

const FOLLOWUP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING },
    citations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          speaker: { type: Type.STRING },
          quote: { type: Type.STRING },
        },
        required: ['quote'],
      },
    },
  },
  required: ['answer', 'citations'],
};

function createClient(apiKey: string): GoogleGenAI {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API key is required. Add it in Settings or configure GEMINI_API_KEY in .env.');
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

function safeJsonParse<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw) throw new Error(fallbackMsg);
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

function lengthGuidance(length: CatchUpPreferences['summaryLength']): string {
  switch (length) {
    case 'brief':
      return 'Length mode: BRIEF. Keep TL;DR to 3 concise sentences, 1-3 short bullets per speaker, and concise topic blocks.';
    case 'detailed':
      return 'Length mode: DETAILED. Write a thorough 3-5 sentence TL;DR, rich speaker bullets covering points/opinions/questions/commitments, and detailed topic timeline entries.';
    case 'full':
      return 'Length mode: FULL CONVERSATION NOTES. Include comprehensive notes across all speaker points, nuanced discussions, full chronological entries, and every detail mentioned.';
  }
}

function languageGuidance(targetLanguage: string): string {
  if (!targetLanguage || targetLanguage.toLowerCase().startsWith('auto')) {
    return 'Language: Detect the primary meeting language and write the entire summary in that same language. Set summaryLanguage to that detected language.';
  }
  return `Language: Detect the meeting language (put it in detectedLanguage), and write ALL summary text (tldr, points, topics, decisions, action items, etc.) in ${targetLanguage}. Set summaryLanguage to "${targetLanguage}".`;
}

export async function generateContextSoFar(
  apiKey: string,
  beforeSegments: TranscriptSegment[],
  parsed: ParsedTranscript,
  targetLanguage: string
): Promise<string> {
  if (beforeSegments.length === 0) return '';
  const ai = createClient(apiKey);
  // Keep up to ~10k chars of pre-missed text (taking beginning and tail if huge)
  let beforeText = formatSegmentsForPrompt(beforeSegments, parsed.timestampMode);
  if (beforeText.length > 10000) {
    beforeText = `${beforeText.slice(0, 4500)}\n...[earlier portion omitted]...\n${beforeText.slice(-4500)}`;
  }

  const res = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: [
      `Summarize what happened BEFORE the user joined in 1-2 neutral sentences ("Context so far").`,
      `Rules: Rely ONLY on the transcript below. Never invent details. If speaker is unknown, say "Unknown Speaker".`,
      languageGuidance(targetLanguage),
      `\nTranscript before the missed window:\n${beforeText}`,
    ].join('\n'),
    config: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          contextSoFar: { type: Type.STRING },
        },
        required: ['contextSoFar'],
      },
    },
  });

  const parsedJson = safeJsonParse<{ contextSoFar: string }>(res.text, 'Failed to parse context summary.');
  return parsedJson.contextSoFar || '';
}

async function summarizeSingleChunk(
  ai: GoogleGenAI,
  chunkText: string,
  prefs: CatchUpPreferences,
  chunkIndex: number,
  totalChunks: number,
  windowLabel: string
): Promise<Omit<MeetingSummary, 'contextSoFar'>> {
  const userMentionInstruction = prefs.userName.trim()
    ? `The user's name is "${prefs.userName.trim()}". In mentionsOfUser, list EVERY place where "${prefs.userName.trim()}" (or clear first-name/role reference to them) is mentioned, asked a question, or assigned a task.`
    : `No user name was specified, so return an empty array [] for mentionsOfUser.`;

  const prompt = [
    `You are MeetCatchUp, a precise meeting analyst helping someone catch up on a meeting portion they missed.`,
    totalChunks > 1
      ? `This is chunk ${chunkIndex + 1} of ${totalChunks} from the missed window (${windowLabel}).`
      : `Missed window analyzed: ${windowLabel}.`,
    ``,
    `STRICT AI BEHAVIOR RULES:`,
    `1. Never invent, extrapolate, or assume any content not explicitly present in the transcript.`,
    `2. If a speaker is unknown or ambiguous, label them "Unknown Speaker". If a detail, deadline, or statement is unclear, write "unclear".`,
    `3. Attribute every point, opinion, question, commitment, decision, and action item strictly to the correct speaker.`,
    `4. Keep tone neutral, clear, and professional.`,
    `5. ${lengthGuidance(prefs.summaryLength)}`,
    `6. ${languageGuidance(prefs.targetLanguage)}`,
    `7. ${userMentionInstruction}`,
    `8. For conversationFlow: group chronologically by topic, note back-and-forth debates or exchanges in "interactions" (e.g. "Priya and Arjun debated the launch date"), and list timestamped entries.`,
    `9. For importantDetails: capture specific numbers, budgets, metrics, dates, deadlines, and URLs/links mentioned (category must be one of: "number", "date", "link", "other").`,
    `10. Return ONLY valid JSON matching the schema.`,
    ``,
    `TRANSCRIPT:`,
    chunkText,
  ].join('\n');

  const res = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: prompt,
    config: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: SUMMARY_SCHEMA,
    },
  });

  return safeJsonParse<Omit<MeetingSummary, 'contextSoFar'>>(
    res.text,
    `Failed to parse summary JSON for chunk ${chunkIndex + 1}.`
  );
}

async function mergeChunkSummaries(
  ai: GoogleGenAI,
  partials: Omit<MeetingSummary, 'contextSoFar'>[],
  prefs: CatchUpPreferences
): Promise<Omit<MeetingSummary, 'contextSoFar'>> {
  if (partials.length === 1) return partials[0];

  const prompt = [
    `You are merging ${partials.length} chronological partial meeting summaries into one cohesive, non-duplicated final JSON summary.`,
    `Rules:`,
    `- Combine points, opinions, questions, and commitments per speaker accurately without losing attribution.`,
    `- Keep conversationFlow chronological and cohesive across chunk boundaries.`,
    `- Deduplicate repeated decisions, action items, open questions, important details, and mentions.`,
    `- Write a cohesive 3-5 sentence TL;DR covering the full missed window.`,
    `- Never invent content. Keep "Unknown Speaker" or "unclear" wherever present.`,
    `- ${lengthGuidance(prefs.summaryLength)}`,
    `- ${languageGuidance(prefs.targetLanguage)}`,
    ``,
    `Partial summaries JSON:`,
    JSON.stringify(partials),
  ].join('\n');

  const res = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: prompt,
    config: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: SUMMARY_SCHEMA,
    },
  });

  return safeJsonParse<Omit<MeetingSummary, 'contextSoFar'>>(res.text, 'Failed to merge chunk summaries.');
}

function enrichSpeakerTimings(
  summary: Omit<MeetingSummary, 'contextSoFar'>,
  targetSegments: TranscriptSegment[],
  hasTimestamps: boolean
): Omit<MeetingSummary, 'contextSoFar'> {
  const durations = computeSpeakerDurations(targetSegments, hasTimestamps);
  const totalSeconds = Object.values(durations).reduce((acc, d) => acc + d.seconds, 0);

  const enrichedSpeakers = summary.speakers.map((sp) => {
    // Match exact or case-insensitive speaker name in computed durations
    const matchKey = Object.keys(durations).find(
      (k) => k.toLowerCase() === sp.name.toLowerCase()
    );
    if (matchKey) {
      const info = durations[matchKey];
      const pct = totalSeconds > 0 ? Math.round((info.seconds / totalSeconds) * 100) : 0;
      const formatted = `${info.estimated ? '~' : ''}${formatDurationHuman(info.seconds)} (${pct}%)`;
      return {
        ...sp,
        speakingTimeSeconds: info.seconds,
        speakingTimeFormatted: formatted,
      };
    }
    return {
      ...sp,
      speakingTimeFormatted: sp.speakingTimeFormatted || 'unclear',
    };
  });

  return {
    ...summary,
    speakers: enrichedSpeakers,
  };
}

export async function summarizeMeetingWithProgress(
  apiKey: string,
  parsed: ParsedTranscript,
  prefs: CatchUpPreferences,
  onProgress: (stage: string, percent: number, detail?: string) => void
): Promise<MeetingSummary> {
  const ai = createClient(apiKey);
  onProgress('Filtering missed time range', 10);

  const { startSeconds, endSeconds } = computeEffectiveRange(parsed, prefs);
  const { beforeSegments, targetSegments } = splitByTimeRange(parsed, startSeconds, endSeconds);

  if (targetSegments.length === 0) {
    throw new Error('No transcript lines fall within the selected time range. Try widening the range.');
  }

  const windowLabel = parsed.hasTimestamps
    ? `${formatSeconds(startSeconds, parsed.timestampMode)} – ${formatSeconds(endSeconds, parsed.timestampMode)}`
    : 'Full transcript (no timestamps detected)';

  let contextSoFar = '';
  if (beforeSegments.length > 0) {
    onProgress('Generating pre-join context', 22, `${beforeSegments.length} earlier lines`);
    contextSoFar = await generateContextSoFar(apiKey, beforeSegments, parsed, prefs.targetLanguage);
  } else if (parsed.hasTimestamps && prefs.filterMode !== 'full') {
    contextSoFar = 'You selected the start of the meeting; no prior context exists before this window.';
  }

  const chunks = chunkSegments(targetSegments, parsed.timestampMode, 14000);
  const partials: Omit<MeetingSummary, 'contextSoFar'>[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const basePct = 30 + Math.round((i / chunks.length) * 50);
    onProgress(
      chunks.length > 1 ? `Analyzing transcript chunk ${i + 1} of ${chunks.length}` : 'Analyzing missed portion with Gemini',
      basePct,
      `${chunks[i].length} segments`
    );
    const chunkText = formatSegmentsForPrompt(chunks[i], parsed.timestampMode);
    const partial = await summarizeSingleChunk(ai, chunkText, prefs, i, chunks.length, windowLabel);
    partials.push(partial);
  }

  let merged: Omit<MeetingSummary, 'contextSoFar'>;
  if (partials.length > 1) {
    onProgress('Merging chunked summaries', 86, `Combining ${partials.length} sections`);
    merged = await mergeChunkSummaries(ai, partials, prefs);
  } else {
    merged = partials[0];
  }

  onProgress('Finalizing speaker metrics & formatting', 95);
  const enriched = enrichSpeakerTimings(merged, targetSegments, parsed.hasTimestamps);

  return {
    ...enriched,
    contextSoFar,
  };
}

export async function transcribeMediaFile(
  apiKey: string,
  filePath: string,
  mimeType: string
): Promise<{ detectedLanguage: string; rawText: string }> {
  const ai = createClient(apiKey);
  const stat = fs.statSync(filePath);
  let uploadedName: string | null = null;

  try {
    let mediaPart: unknown;
    if (stat.size <= 12 * 1024 * 1024) {
      const base64Data = fs.readFileSync(filePath).toString('base64');
      mediaPart = {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      };
    } else {
      const uploaded = await ai.files.upload({
        file: filePath,
        config: { mimeType },
      });
      uploadedName = uploaded.name || null;

      // Poll until ACTIVE if needed
      let fileState = uploaded.state;
      let attempts = 0;
      while (fileState === 'PROCESSING' && attempts < 30 && uploadedName) {
        await new Promise((r) => setTimeout(r, 2000));
        const check = await ai.files.get({ name: uploadedName });
        fileState = check.state;
        attempts++;
      }
      if (fileState === 'FAILED') {
        throw new Error('Gemini failed to process the uploaded media file.');
      }
      mediaPart = {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType || mimeType,
        },
      };
    }

    const prompt = [
      `Transcribe this meeting audio/video recording accurately with speaker diarization and timestamps.`,
      `Rules:`,
      `1. Identify distinct speakers consistently (e.g., "Speaker 1", "Speaker 2", or their real names if spoken/addressed in the meeting).`,
      `2. If a speaker cannot be reliably identified or differentiated, use "Unknown Speaker".`,
      `3. Include accurate startTime and endTime in MM:SS or HH:MM:SS format.`,
      `4. Never invent words. If audio is unintelligible, write "[unclear]".`,
      `5. Preserve each speaker's spoken language. The conversation may switch between Tamil and English, including within a sentence.`,
      `6. Write Tamil words in Tamil script and English words in Latin script. Do not translate or transliterate either language.`,
    ].join('\n');

    const res = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: [mediaPart as never, prompt],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: TRANSCRIPTION_SCHEMA,
      },
    });

    const json = safeJsonParse<{
      detectedLanguage: string;
      segments: { startTime: string; endTime?: string; speaker: string; text: string }[];
    }>(res.text, 'Failed to parse transcription output from Gemini.');

    const rawText = json.segments
      .map((s) => `[${s.startTime}] ${s.speaker || 'Unknown Speaker'}: ${s.text}`)
      .join('\n');

    return {
      detectedLanguage: json.detectedLanguage || 'Unknown',
      rawText,
    };
  } finally {
    if (uploadedName) {
      try {
        await ai.files.delete({ name: uploadedName });
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

export async function cleanupTranscriptWithGemini(
  apiKey: string,
  rawText: string
): Promise<{ cleanedText: string; detectedLanguage: string }> {
  const ai = createClient(apiKey);
  const res = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: [
      `Clean up this raw meeting transcript (punctuation, obvious speech-to-text typos, and speaker line formatting).`,
      `Rules:`,
      `- Format each utterance as: [TIMESTAMP] Speaker Name: utterance (or Speaker Name: utterance if no timestamps exist).`,
      `- NEVER invent content, never change meaning, and if speaker is not clear from the text, keep "Unknown Speaker".`,
      `- Preserve all original timestamps.`,
      `\nRaw transcript:\n${rawText.slice(0, 28000)}`,
    ].join('\n'),
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: { type: Type.STRING },
          cleanedText: { type: Type.STRING },
        },
        required: ['detectedLanguage', 'cleanedText'],
      },
    },
  });

  return safeJsonParse<{ cleanedText: string; detectedLanguage: string }>(
    res.text,
    'Failed to clean up transcript.'
  );
}

export async function answerFollowUpQuestion(
  apiKey: string,
  question: string,
  transcriptText: string,
  chatHistory: ChatMessage[],
  targetLanguage: string
): Promise<{ answer: string; citations: ChatCitation[] }> {
  const ai = createClient(apiKey);
  const recentHistory = chatHistory
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  // Trim transcript if ultra-long to fit context safely
  const safeTranscript =
    transcriptText.length > 60000
      ? `${transcriptText.slice(0, 30000)}\n...[middle omitted for length]...\n${transcriptText.slice(-30000)}`
      : transcriptText;

  const langNote =
    targetLanguage && !targetLanguage.toLowerCase().startsWith('auto')
      ? `Answer in ${targetLanguage}.`
      : `Answer in the same language as the user's question.`;

  const res = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: [
      `You are MeetCatchUp's Q&A assistant. Answer the user's question strictly using ONLY the provided meeting transcript.`,
      `Rules:`,
      `- Never invent facts or infer unstated details.`,
      `- If the transcript does not contain the answer, say clearly that it was not mentioned or is unclear in the transcript.`,
      `- Cite exact timestamps and speaker names in "citations" with short verbatim quotes.`,
      `- ${langNote}`,
      recentHistory ? `\nRecent conversation:\n${recentHistory}` : '',
      `\nTranscript:\n${safeTranscript}`,
      `\nUser question: ${question}`,
    ].join('\n'),
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: FOLLOWUP_SCHEMA,
    },
  });

  return safeJsonParse<{ answer: string; citations: ChatCitation[] }>(
    res.text,
    'Failed to parse follow-up response.'
  );
}
