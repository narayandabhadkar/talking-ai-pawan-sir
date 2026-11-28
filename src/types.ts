export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type VoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type LanguagePreference = 'auto' | 'hi-IN' | 'mr-IN' | 'en-IN';

export type EngineMode = 'live-thinking' | 'live-fast' | 'turn-fallback';

export interface ReminderItem {
  id: string;
  title: string;
  dateTime: string;
  completed: boolean;
  createdAt: string;
}

export interface AlarmItem {
  id: string;
  time: string; // HH:MM (24h) or readable time
  label: string;
  enabled: boolean;
  createdAt: string;
}

export interface TimerItem {
  id: string;
  label: string;
  durationSeconds: number;
  endsAt: number; // epoch ms
  createdAt: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  dateTime: string;
  notes?: string;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  category: 'preference' | 'project' | 'routine' | 'contact' | 'fact';
  key: string;
  content: string;
  updatedAt: string;
}

export interface ContactItem {
  id: string;
  name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  relationship?: string;
}

export interface SmartDeviceItem {
  id: string;
  entityId: string;
  name: string;
  room: string;
  type: 'light' | 'fan' | 'switch' | 'ac';
  state: 'on' | 'off';
  brightness?: number;
}

export interface SmartHomeState {
  connected: boolean;
  homeAssistantUrl: string;
  lastCheckedAt?: string;
  lastError?: string;
  devices: SmartDeviceItem[];
}

export interface ConversationSnippet {
  id: string;
  role: 'user' | 'pawan';
  text: string;
  timestamp: string;
  toolUsed?: string;
}

export interface PawanSettings {
  voiceName: VoiceName;
  languagePreference: LanguagePreference;
  speakingSpeed: number;
  volume: number;
  engineMode: EngineMode;
  wakeWordEnabled: boolean;
  autoSaveMemory: boolean;
}

export interface SearchCitation {
  title: string;
  uri: string;
}

export interface PendingAction {
  id: string;
  type: 'whatsapp' | 'email' | 'call' | 'open_url' | 'smart_home_confirm';
  title: string;
  summary: string;
  recipient?: string;
  payload: Record<string, string>;
  actionUrl?: string;
  createdAt: string;
}

export interface AppDatabaseState {
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  timers: TimerItem[];
  events: CalendarEventItem[];
  memories: MemoryItem[];
  contacts: ContactItem[];
  smartHome: SmartHomeState;
  conversations: ConversationSnippet[];
  settings: PawanSettings;
}

export interface LiveServerPacket {
  type:
    | 'session_ready'
    | 'audio'
    | 'interrupted'
    | 'input_transcript'
    | 'output_transcript'
    | 'interaction_status'
    | 'turn_complete'
    | 'tool_activity'
    | 'pending_action'
    | 'citations'
    | 'state_sync'
    | 'error';
  audio?: string;
  text?: string;
  status?: 'IN_PROGRESS' | 'IDLE';
  toolName?: string;
  toolStatus?: 'running' | 'done' | 'error';
  toolDetail?: string;
  action?: PendingAction;
  citations?: SearchCitation[];
  state?: AppDatabaseState;
  errorCode?: string;
  errorMessage?: string;
  model?: string;
}
