import type { ChatMessage, LanguageMode } from './disasterLogic';
import type { WeatherLocation } from './weatherLogic';

export interface MemoryNote {
  id: string;
  text: string;
  createdAt: string;
  source: 'manual' | 'chat' | 'auto';
}

export interface StoredPreferences {
  language?: LanguageMode;
  voiceId?: string;
  autoSpeak?: boolean;
  location?: WeatherLocation;
  autoCaptureAccount?: boolean;
}

export const MEMORY_STORAGE_KEY = 'iconic_ai_saved_memories_v1';
export const CHAT_HISTORY_STORAGE_KEY = 'iconic_ai_chat_history_v1';
export const PREFERENCES_STORAGE_KEY = 'iconic_ai_preferences_v1';

export const MAX_SAVED_MEMORIES = 25;
export const MAX_MEMORY_LENGTH = 240;
export const MAX_PERSISTED_CHAT_MESSAGES = 30;

export function normalizeMemoryText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_LENGTH);
}

export function addMemoryNote(
  existing: MemoryNote[],
  rawText: string,
  source: MemoryNote['source'] = 'manual',
  nowIso = new Date().toISOString(),
): {
  added: boolean;
  duplicate: boolean;
  notes: MemoryNote[];
  note?: MemoryNote;
  error?: string;
} {
  const clean = normalizeMemoryText(rawText);
  if (!clean) {
    return {
      added: false,
      duplicate: false,
      notes: existing,
      error: 'Please enter a detail to remember first.',
    };
  }

  const normalizedKey = clean.toLowerCase();
  if (existing.some((item) => item.text.toLowerCase() === normalizedKey)) {
    return {
      added: false,
      duplicate: true,
      notes: existing,
    };
  }

  const note: MemoryNote = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: clean,
    createdAt: nowIso,
    source,
  };

  return {
    added: true,
    duplicate: false,
    note,
    notes: [note, ...existing].slice(0, MAX_SAVED_MEMORIES),
  };
}

export function removeMemoryNote(existing: MemoryNote[], id: string): MemoryNote[] {
  return existing.filter((item) => item.id !== id);
}

export function isMemorySaved(existing: MemoryNote[], rawText: string): boolean {
  const clean = normalizeMemoryText(rawText).toLowerCase();
  if (!clean) return false;
  return existing.some((item) => item.text.toLowerCase() === clean);
}

export function extractRememberDirective(rawPrompt: string): {
  matched: boolean;
  fact: string | null;
} {
  const trimmed = rawPrompt.replace(/\s+/g, ' ').trim();
  if (!trimmed) return { matched: false, fact: null };

  // Do not treat recall questions ("Do you remember...", "Kya tumhe yaad hai...") as save commands
  if (
    /^(?:do you remember|can you remember|what do you remember|kya tumhe yaad|tumhe yaad hai|kya aapko yaad|aapko yaad hai|क्या तुम्हें याद|क्या आपको याद)/i.test(
      trimmed,
    )
  ) {
    return { matched: false, fact: null };
  }

  const patterns: RegExp[] = [
    /^(?:please\s+)?remember(?:\s+that|\s+this)?\s*[:,\-]?\s+(.+)$/i,
    /^(?:plz\s+|please\s+)?(?:isse\s+|ye\s+|yeh\s+)?yaad\s+rakh(?:o|na|iye|naa)(?:\s+ki)?\s*[:,\-]?\s*(.+)$/i,
    /^(?:कृपया\s+)?(?:इसे\s+|यह\s+)?याद\s+रख(?:ो|ना|िए|ें)(?:\s+कि)?\s*[:,\-]?\s*(.+)$/u,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match && match[1]) {
      const candidate = normalizeMemoryText(match[1].replace(/[.?!]+$/, ''));
      if (candidate.length >= 3) {
        return { matched: true, fact: candidate };
      }
    }
  }

  return { matched: false, fact: null };
}

export function formatMemoriesForSystemPrompt(
  memories: Array<string | MemoryNote> | undefined,
): string {
  if (!Array.isArray(memories) || memories.length === 0) return '';

  const cleaned = memories
    .map((entry) => (typeof entry === 'string' ? normalizeMemoryText(entry) : normalizeMemoryText(entry.text)))
    .filter(Boolean)
    .slice(0, MAX_SAVED_MEMORIES);

  if (cleaned.length === 0) return '';

  return [
    'USER SAVED MEMORIES (Persistently remembered facts across sessions — use naturally when helpful and recall accurately when asked):',
    ...cleaned.map((fact, idx) => `${idx + 1}. ${fact}`),
  ].join('\n');
}

export function sanitizeIncomingMemories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of raw) {
    const rawStr =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && 'text' in item && typeof (item as { text?: unknown }).text === 'string'
          ? (item as { text: string }).text
          : '';
    const clean = normalizeMemoryText(rawStr);
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
      if (out.length >= MAX_SAVED_MEMORIES) break;
    }
  }
  return out;
}

export function loadStoredMemories(): MemoryNote[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MemoryNote =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as MemoryNote).id === 'string' &&
          typeof (item as MemoryNote).text === 'string' &&
          (item as MemoryNote).text.trim().length > 0,
      )
      .slice(0, MAX_SAVED_MEMORIES);
  } catch {
    return [];
  }
}

export function saveStoredMemories(notes: MemoryNote[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      MEMORY_STORAGE_KEY,
      JSON.stringify(notes.slice(0, MAX_SAVED_MEMORIES)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStoredMessages(): ChatMessage[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const valid = parsed.filter(
      (msg): msg is ChatMessage =>
        Boolean(msg) &&
        typeof msg === 'object' &&
        typeof (msg as ChatMessage).id === 'string' &&
        ((msg as ChatMessage).role === 'user' || (msg as ChatMessage).role === 'ai') &&
        typeof (msg as ChatMessage).text === 'string',
    );
    return valid.length > 0 ? valid.slice(-MAX_PERSISTED_CHAT_MESSAGES) : null;
  } catch {
    return null;
  }
}

export function saveStoredMessages(messages: ChatMessage[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const sanitized = messages.slice(-MAX_PERSISTED_CHAT_MESSAGES).map((msg) => {
      if (!msg.imagePreviewUrl) return msg;
      const { imagePreviewUrl: _omit, ...rest } = msg;
      return rest;
    });
    window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStoredPreferences(): StoredPreferences {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoredPreferences) : {};
  } catch {
    return {};
  }
}

export function saveStoredPreferences(prefs: StoredPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
