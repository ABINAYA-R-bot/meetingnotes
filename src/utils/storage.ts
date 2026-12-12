import type { ChatMessage, SavedMeeting } from '../../shared/types.ts';

const HISTORY_KEY = 'meetcatchup_history_v1';
const API_KEY_STORAGE = 'meetcatchup_gemini_api_key_v1';
const THEME_KEY = 'meetcatchup_theme_v1';

export function loadHistory(): SavedMeeting[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMeetingToHistory(meeting: SavedMeeting): SavedMeeting[] {
  const existing = loadHistory().filter((m) => m.id !== meeting.id);
  const updated = [meeting, ...existing].slice(0, 30);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated;
}

export function updateMeetingChat(meetingId: string, chatHistory: ChatMessage[]): SavedMeeting[] {
  const existing = loadHistory();
  const updated = existing.map((m) => (m.id === meetingId ? { ...m, chatHistory } : m));
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function deleteMeetingFromHistory(meetingId: string): SavedMeeting[] {
  const updated = loadHistory().filter((m) => m.id !== meetingId);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  return updated;
}

export function loadApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

export function saveApiKey(key: string): void {
  if (key.trim()) {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
}

export function loadTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme);
}

export function clearAllMeetCatchUpData(): void {
  localStorage.removeItem(HISTORY_KEY);
  localStorage.removeItem(API_KEY_STORAGE);
}
