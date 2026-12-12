export type SourceType = 'file' | 'paste' | 'media' | 'live';

export type TimestampMode = 'clock' | 'elapsed' | 'none';

export type FilterMode = 'full' | 'range' | 'joined_late' | 'left_early';

export type SummaryLength = 'brief' | 'detailed' | 'full';

export interface TranscriptSegment {
  id: string;
  speaker: string;
  text: string;
  startSeconds?: number;
  endSeconds?: number;
  timestampLabel?: string;
}

export interface ParsedTranscript {
  segments: TranscriptSegment[];
  rawText: string;
  hasTimestamps: boolean;
  timestampMode: TimestampMode;
  minSeconds: number;
  maxSeconds: number;
  detectedSpeakers: string[];
  sourceType: SourceType;
  sourceName?: string;
}

export interface CatchUpPreferences {
  filterMode: FilterMode;
  rangeStartSeconds: number;
  rangeEndSeconds: number;
  lateMinutes: number;
  earlyMinutes: number;
  userName: string;
  summaryLength: SummaryLength;
  targetLanguage: string;
}

export interface SpeakerSummary {
  name: string;
  speakingTimeSeconds?: number;
  speakingTimeFormatted: string;
  points: string[];
  opinions: string[];
  questions: string[];
  commitments: string[];
}

export interface TimelineEntry {
  timestamp: string;
  speaker: string;
  summary: string;
}

export interface TopicFlow {
  topic: string;
  startTime: string;
  endTime: string;
  summary: string;
  interactions: string[];
  entries: TimelineEntry[];
}

export interface KeyDecision {
  decision: string;
  agreedBy: string[];
  timestamp?: string;
}

export interface ActionItem {
  task: string;
  owner: string;
  deadline: string;
  timestamp?: string;
}

export interface OpenQuestion {
  question: string;
  raisedBy: string;
  status: string;
}

export interface ImportantDetail {
  category: 'number' | 'date' | 'link' | 'other';
  value: string;
  context: string;
}

export interface UserMention {
  timestamp: string;
  speaker: string;
  type: 'mention' | 'task' | 'question';
  excerpt: string;
}

export interface MeetingSummary {
  detectedLanguage: string;
  summaryLanguage: string;
  meetingTitle: string;
  contextSoFar: string;
  tldr: string;
  speakers: SpeakerSummary[];
  conversationFlow: TopicFlow[];
  keyDecisions: KeyDecision[];
  actionItems: ActionItem[];
  openQuestions: OpenQuestion[];
  importantDetails: ImportantDetail[];
  mentionsOfUser: UserMention[];
}

export interface ChatCitation {
  timestamp?: string;
  speaker?: string;
  quote: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
  createdAt: string;
}

export interface SavedMeeting {
  id: string;
  createdAt: string;
  title: string;
  sourceType: SourceType;
  sourceName?: string;
  parsedTranscript: ParsedTranscript;
  preferences: CatchUpPreferences;
  summary: MeetingSummary;
  chatHistory: ChatMessage[];
}

export interface SummarizeProgressEvent {
  type: 'progress' | 'done' | 'error';
  stage?: string;
  percent?: number;
  detail?: string;
  summary?: MeetingSummary;
  error?: string;
}
