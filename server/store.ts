import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AlarmItem,
  AppDatabaseState,
  CalendarEventItem,
  ContactItem,
  ConversationSnippet,
  MemoryItem,
  PawanSettings,
  ReminderItem,
  SmartHomeState,
  TimerItem,
} from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'pawan_boss_db.json');

const DEFAULT_SETTINGS: PawanSettings = {
  voiceName: 'Kore',
  languagePreference: 'auto',
  speakingSpeed: 1.0,
  volume: 1.0,
  engineMode: 'live-thinking',
  wakeWordEnabled: false,
  autoSaveMemory: false,
};

const DEFAULT_STATE: AppDatabaseState = {
  reminders: [],
  alarms: [],
  timers: [],
  events: [],
  memories: [
    {
      id: 'mem-owner',
      category: 'fact',
      key: 'Owner Identity',
      content: 'Owner is Pawan Boss (@PawanVlogs-d9b). Address him warmly and respectfully as Boss or Pawan Boss.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'mem-lang',
      category: 'preference',
      key: 'Language Preference',
      content: 'Primary conversational language is Hindi (hi-IN); also fluent in Marathi (mr-IN) and English (en-IN).',
      updatedAt: new Date().toISOString(),
    },
  ],
  contacts: [],
  smartHome: {
    connected: false,
    homeAssistantUrl: '',
    devices: [],
  },
  conversations: [],
  settings: DEFAULT_SETTINGS,
};

// Runtime-only Home Assistant token kept in memory or env, never leaked to client JSON
let homeAssistantToken = process.env.HOME_ASSISTANT_TOKEN || '';

export function getHomeAssistantToken(): string {
  return homeAssistantToken;
}

export function setHomeAssistantToken(token: string): void {
  homeAssistantToken = token.trim();
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadState(): AppDatabaseState {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    saveState(DEFAULT_STATE);
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppDatabaseState>;
    const now = Date.now();
    return {
      reminders: parsed.reminders ?? [],
      alarms: parsed.alarms ?? [],
      timers: (parsed.timers ?? []).filter((t) => t.endsAt > now - 60_000),
      events: parsed.events ?? [],
      memories: parsed.memories ?? DEFAULT_STATE.memories,
      contacts: parsed.contacts ?? [],
      smartHome: parsed.smartHome ?? DEFAULT_STATE.smartHome,
      conversations: parsed.conversations ?? [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state: AppDatabaseState): void {
  ensureDataDir();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function addReminder(title: string, dateTime: string): ReminderItem {
  const state = loadState();
  const item: ReminderItem = {
    id: makeId('rem'),
    title: title.trim(),
    dateTime: dateTime.trim(),
    completed: false,
    createdAt: new Date().toISOString(),
  };
  state.reminders.unshift(item);
  saveState(state);
  return item;
}

export function updateReminder(
  reminderId: string,
  patch: Partial<Pick<ReminderItem, 'title' | 'dateTime' | 'completed'>>
): ReminderItem | null {
  const state = loadState();
  const idx = state.reminders.findIndex((r) => r.id === reminderId);
  if (idx === -1) return null;
  state.reminders[idx] = { ...state.reminders[idx], ...patch };
  saveState(state);
  return state.reminders[idx];
}

export function deleteReminder(reminderId: string): boolean {
  const state = loadState();
  const before = state.reminders.length;
  state.reminders = state.reminders.filter((r) => r.id !== reminderId);
  if (state.reminders.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function addAlarm(time: string, label: string): AlarmItem {
  const state = loadState();
  const item: AlarmItem = {
    id: makeId('alm'),
    time: time.trim(),
    label: label.trim() || 'Pawan Boss Alarm',
    enabled: true,
    createdAt: new Date().toISOString(),
  };
  state.alarms.unshift(item);
  saveState(state);
  return item;
}

export function toggleAlarm(alarmId: string, enabled?: boolean): AlarmItem | null {
  const state = loadState();
  const idx = state.alarms.findIndex((a) => a.id === alarmId);
  if (idx === -1) return null;
  state.alarms[idx].enabled = enabled ?? !state.alarms[idx].enabled;
  saveState(state);
  return state.alarms[idx];
}

export function deleteAlarm(alarmId: string): boolean {
  const state = loadState();
  const before = state.alarms.length;
  state.alarms = state.alarms.filter((a) => a.id !== alarmId);
  if (state.alarms.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function addTimer(durationSeconds: number, label: string): TimerItem {
  const state = loadState();
  const safeDuration = Math.max(1, Math.min(86400, Math.round(durationSeconds)));
  const item: TimerItem = {
    id: makeId('tmr'),
    label: label.trim() || 'Timer',
    durationSeconds: safeDuration,
    endsAt: Date.now() + safeDuration * 1000,
    createdAt: new Date().toISOString(),
  };
  state.timers.unshift(item);
  saveState(state);
  return item;
}

export function deleteTimer(timerId: string): boolean {
  const state = loadState();
  const before = state.timers.length;
  state.timers = state.timers.filter((t) => t.id !== timerId);
  if (state.timers.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function addCalendarEvent(title: string, dateTime: string, notes?: string): CalendarEventItem {
  const state = loadState();
  const item: CalendarEventItem = {
    id: makeId('evt'),
    title: title.trim(),
    dateTime: dateTime.trim(),
    notes: notes?.trim(),
    createdAt: new Date().toISOString(),
  };
  state.events.unshift(item);
  saveState(state);
  return item;
}

export function deleteCalendarEvent(eventId: string): boolean {
  const state = loadState();
  const before = state.events.length;
  state.events = state.events.filter((e) => e.id !== eventId);
  if (state.events.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function upsertMemory(
  category: MemoryItem['category'],
  key: string,
  content: string
): MemoryItem {
  const state = loadState();
  const existingIdx = state.memories.findIndex(
    (m) => m.key.toLowerCase() === key.trim().toLowerCase()
  );
  const now = new Date().toISOString();
  if (existingIdx !== -1) {
    state.memories[existingIdx] = {
      ...state.memories[existingIdx],
      category,
      content: content.trim(),
      updatedAt: now,
    };
    saveState(state);
    return state.memories[existingIdx];
  }
  const item: MemoryItem = {
    id: makeId('mem'),
    category,
    key: key.trim(),
    content: content.trim(),
    updatedAt: now,
  };
  state.memories.unshift(item);
  saveState(state);
  return item;
}

export function updateMemoryById(memoryId: string, content: string, key?: string): MemoryItem | null {
  const state = loadState();
  const idx = state.memories.findIndex((m) => m.id === memoryId);
  if (idx === -1) return null;
  state.memories[idx] = {
    ...state.memories[idx],
    ...(key ? { key: key.trim() } : {}),
    content: content.trim(),
    updatedAt: new Date().toISOString(),
  };
  saveState(state);
  return state.memories[idx];
}

export function deleteMemoryById(memoryId: string): boolean {
  const state = loadState();
  const before = state.memories.length;
  state.memories = state.memories.filter((m) => m.id !== memoryId);
  if (state.memories.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function addContact(contact: Omit<ContactItem, 'id'>): ContactItem {
  const state = loadState();
  const item: ContactItem = {
    id: makeId('cnt'),
    name: contact.name.trim(),
    phone: contact.phone?.trim(),
    whatsapp: contact.whatsapp?.trim(),
    email: contact.email?.trim(),
    relationship: contact.relationship?.trim(),
  };
  state.contacts.unshift(item);
  saveState(state);
  return item;
}

export function deleteContact(contactId: string): boolean {
  const state = loadState();
  const before = state.contacts.length;
  state.contacts = state.contacts.filter((c) => c.id !== contactId);
  if (state.contacts.length !== before) {
    saveState(state);
    return true;
  }
  return false;
}

export function appendConversation(role: 'user' | 'pawan', text: string, toolUsed?: string): ConversationSnippet {
  const state = loadState();
  const item: ConversationSnippet = {
    id: makeId('msg'),
    role,
    text: text.trim(),
    timestamp: new Date().toISOString(),
    toolUsed,
  };
  state.conversations.unshift(item);
  if (state.conversations.length > 80) {
    state.conversations = state.conversations.slice(0, 80);
  }
  saveState(state);
  return item;
}

export function clearConversations(): void {
  const state = loadState();
  state.conversations = [];
  saveState(state);
}

export function updateSettings(patch: Partial<PawanSettings>): PawanSettings {
  const state = loadState();
  state.settings = { ...state.settings, ...patch };
  saveState(state);
  return state.settings;
}

export function updateSmartHome(patch: Partial<SmartHomeState>): SmartHomeState {
  const state = loadState();
  state.smartHome = { ...state.smartHome, ...patch };
  saveState(state);
  return state.smartHome;
}
