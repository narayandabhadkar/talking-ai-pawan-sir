import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Keyboard,
  Send,
  ExternalLink,
  AlertTriangle,
  Settings,
  X,
  VolumeX,
  CheckCircle2,
  BellRing,
  Sparkles,
  Smartphone,
  Home,
  CalendarClock,
} from 'lucide-react';
import { LiveAudioEngine, speakWithBrowserFallback } from './audio/liveAudioEngine';
import { PawanOrbCanvas } from './components/PawanOrbCanvas';
import { AssistantHubView } from './components/AssistantHubView';
import { SmartHomeView } from './components/SmartHomeView';
import { AndroidStudioView } from './components/AndroidStudioView';
import { SettingsModal } from './components/SettingsModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import type {
  AppDatabaseState,
  LiveServerPacket,
  MemoryItem,
  OrbState,
  PawanSettings,
  PendingAction,
  SearchCitation,
} from './types';

type ActiveTab = 'voice' | 'assistant' | 'smarthome' | 'android';

const DEFAULT_CLIENT_STATE: AppDatabaseState = {
  reminders: [],
  alarms: [],
  timers: [],
  events: [],
  memories: [],
  contacts: [],
  smartHome: { connected: false, homeAssistantUrl: '', devices: [] },
  conversations: [],
  settings: {
    voiceName: 'Kore',
    languagePreference: 'auto',
    speakingSpeed: 1.0,
    volume: 1.0,
    engineMode: 'live-thinking',
    wakeWordEnabled: false,
    autoSaveMemory: false,
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('voice');
  const [dbState, setDbState] = useState<AppDatabaseState>(DEFAULT_CLIENT_STATE);
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [sessionActive, setSessionActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState('Standby');
  const [userCaption, setUserCaption] = useState('');
  const [pawanCaption, setPawanCaption] = useState('');
  const [toolBanner, setToolBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [citations, setCitations] = useState<SearchCitation[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickInputOpen, setQuickInputOpen] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [turnBusy, setTurnBusy] = useState(false);
  const [wakeWordStatus, setWakeWordStatus] = useState<'off' | 'listening' | 'unsupported'>('off');
  const [activeAlert, setActiveAlert] = useState<{ id: string; title: string } | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);

  const audioEngine = useMemo(() => new LiveAudioEngine(), []);
  const wsRef = useRef<WebSocket | null>(null);
  const isSpeakingRef = useRef(false);
  const isThinkingRef = useRef(false);
  const sessionActiveRef = useRef(false);
  const firedAlertsRef = useRef<Set<string>>(new Set());
  const wakeRecRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    sessionActiveRef.current = sessionActive;
  }, [sessionActive]);

  // Sync audio volume & speed from settings
  useEffect(() => {
    audioEngine.setVolume(dbState.settings.volume);
    audioEngine.setPlaybackRate(dbState.settings.speakingSpeed);
  }, [audioEngine, dbState.settings.volume, dbState.settings.speakingSpeed]);

  // Audio playback state -> Orb state
  useEffect(() => {
    audioEngine.onSpeakingStateChange = (speaking) => {
      isSpeakingRef.current = speaking;
      if (speaking) {
        setOrbState('speaking');
      } else if (sessionActiveRef.current) {
        setOrbState(isThinkingRef.current ? 'thinking' : 'listening');
      } else {
        setOrbState('idle');
      }
    };
  }, [audioEngine]);

  // Network & Battery listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const nav = navigator as unknown as {
      getBattery?: () => Promise<{ level: number; addEventListener: (e: string, cb: () => void) => void }>;
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          setBatteryLevel(Math.round(bat.level * 100));
          bat.addEventListener('levelchange', () => setBatteryLevel(Math.round(bat.level * 100)));
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = (await res.json()) as AppDatabaseState;
        setDbState(data);
      }
    } catch {
      // Ignore transient fetch error
    }
  }, []);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  // Timer & Alarm trigger watcher
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      for (const timer of dbState.timers) {
        if (timer.endsAt <= now && !firedAlertsRef.current.has(timer.id)) {
          firedAlertsRef.current.add(timer.id);
          audioEngine.playAlarmChime();
          setActiveAlert({ id: timer.id, title: `Timer complete: ${timer.label}` });
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('PAWAN AI BOSS', { body: `Timer complete: ${timer.label}` });
          }
        }
      }

      const d = new Date();
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const minuteKeyPrefix = `${d.toDateString()}-${hhmm}`;
      for (const alarm of dbState.alarms) {
        const normalizedTime = alarm.time.slice(0, 5);
        const key = `${alarm.id}-${minuteKeyPrefix}`;
        if (alarm.enabled && normalizedTime === hhmm && !firedAlertsRef.current.has(key)) {
          firedAlertsRef.current.add(key);
          audioEngine.playAlarmChime();
          setActiveAlert({ id: key, title: `Alarm: ${alarm.label} (${alarm.time})` });
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('PAWAN AI BOSS Alarm', { body: alarm.label });
          }
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [audioEngine, dbState.alarms, dbState.timers]);

  const stopLiveSession = useCallback(async () => {
    setSessionActive(false);
    sessionActiveRef.current = false;
    setMicActive(false);
    isThinkingRef.current = false;
    setConnectionLabel('Standby');
    setToolBanner(null);

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    await audioEngine.stopCapture();
    audioEngine.interruptPlayback();
    setOrbState('idle');
  }, [audioEngine]);

  const startLiveSession = useCallback(async () => {
    if (sessionActiveRef.current) return;
    setErrorBanner(null);
    setCitations([]);
    setToolBanner(null);

    // Stop wake word recognizer before claiming microphone
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.stop();
      } catch {
        // Ignore
      }
      wakeRecRef.current = null;
    }

    if (dbState.settings.engineMode === 'turn-fallback') {
      setQuickInputOpen(true);
      setConnectionLabel('Standard Turn Mode');
      return;
    }

    if (!navigator.onLine) {
      setOrbState('error');
      setErrorBanner('Internet connection unavailable. Connect to Wi-Fi or mobile data.');
      return;
    }

    setOrbState('thinking');
    setConnectionLabel('Connecting to Pawan Live...');

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProto}//${window.location.host}/live?voice=${encodeURIComponent(
      dbState.settings.voiceName
    )}&mode=${encodeURIComponent(dbState.settings.engineMode === 'live-fast' ? 'live-fast' : 'live-thinking')}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = async (event) => {
      try {
        const pkt = JSON.parse(event.data) as LiveServerPacket;
        switch (pkt.type) {
          case 'session_ready': {
            setSessionActive(true);
            sessionActiveRef.current = true;
            setConnectionLabel('Live Audio-to-Audio');
            try {
              await audioEngine.startCapture((base64Pcm) => {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
                }
              });
              setMicActive(true);
              setOrbState('listening');
            } catch (micErr) {
              const msg =
                micErr instanceof Error
                  ? micErr.message
                  : 'Microphone permission denied. Please allow microphone access.';
              setErrorBanner(msg);
              setOrbState('error');
              await stopLiveSession();
            }
            break;
          }

          case 'audio': {
            if (pkt.audio) {
              audioEngine.enqueuePcm24k(pkt.audio);
            }
            break;
          }

          case 'interrupted': {
            audioEngine.interruptPlayback();
            isThinkingRef.current = false;
            setOrbState(sessionActiveRef.current ? 'listening' : 'idle');
            break;
          }

          case 'input_transcript': {
            if (pkt.text) {
              setUserCaption((prev) => (prev + pkt.text).slice(-240));
              setPawanCaption('');
            }
            break;
          }

          case 'output_transcript': {
            if (pkt.text) {
              setPawanCaption((prev) => (prev + pkt.text).slice(-380));
            }
            break;
          }

          case 'interaction_status': {
            isThinkingRef.current = pkt.status === 'IN_PROGRESS';
            if (pkt.status === 'IN_PROGRESS' && !isSpeakingRef.current) {
              setOrbState('thinking');
            } else if (pkt.status === 'IDLE' && !isSpeakingRef.current && sessionActiveRef.current) {
              setOrbState('listening');
            }
            break;
          }

          case 'turn_complete': {
            isThinkingRef.current = false;
            if (pkt.state) setDbState(pkt.state);
            if (!isSpeakingRef.current && sessionActiveRef.current) {
              setOrbState('listening');
            }
            setTimeout(() => setUserCaption(''), 3500);
            break;
          }

          case 'tool_activity': {
            if (pkt.toolStatus === 'running') {
              setToolBanner(`Running ${pkt.toolName}...`);
              if (!isSpeakingRef.current) setOrbState('thinking');
            } else if (pkt.toolStatus === 'error') {
              setToolBanner(pkt.toolDetail || `${pkt.toolName} reported an issue`);
            } else {
              setToolBanner(null);
            }
            break;
          }

          case 'pending_action': {
            if (pkt.action) {
              setPendingActions((prev) => [pkt.action!, ...prev].slice(0, 4));
            }
            break;
          }

          case 'citations': {
            if (pkt.citations) {
              setCitations(pkt.citations);
            }
            break;
          }

          case 'state_sync': {
            if (pkt.state) setDbState(pkt.state);
            break;
          }

          case 'error': {
            setErrorBanner(pkt.errorMessage || 'Live session error.');
            setOrbState('error');
            setSessionActive(false);
            sessionActiveRef.current = false;
            setMicActive(false);
            await audioEngine.stopCapture();
            break;
          }
        }
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onerror = () => {
      setErrorBanner('WebSocket connection error. Verify network or try Standard Turn Mode.');
      setOrbState('error');
      setSessionActive(false);
      sessionActiveRef.current = false;
      setMicActive(false);
    };

    ws.onclose = () => {
      if (sessionActiveRef.current) {
        void stopLiveSession();
      }
    };
  }, [audioEngine, dbState.settings.engineMode, dbState.settings.voiceName, stopLiveSession]);

  // Wake Word local recognition ("Hey Pawan" / "Pawan") when standby is enabled
  useEffect(() => {
    if (!dbState.settings.wakeWordEnabled || sessionActive) {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.stop();
        } catch {
          // Ignore
        }
        wakeRecRef.current = null;
      }
      setWakeWordStatus('off');
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setWakeWordStatus('unsupported');
      return;
    }

    let cancelled = false;
    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };

    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = dbState.settings.languagePreference === 'auto' ? 'hi-IN' : dbState.settings.languagePreference;

    rec.onresult = (event) => {
      for (let i = 0; i < event.results.length; i++) {
        const text = event.results[i]?.[0]?.transcript?.toLowerCase() || '';
        if (
          text.includes('hey pawan') ||
          text.includes('ok pawan') ||
          text.includes('pawan') ||
          text.includes('पवन')
        ) {
          cancelled = true;
          rec.stop();
          void startLiveSession();
          break;
        }
      }
    };

    rec.onerror = () => {
      // Avoid tight restart loops on permission denial
    };

    rec.onend = () => {
      if (!cancelled && dbState.settings.wakeWordEnabled && !sessionActiveRef.current) {
        setTimeout(() => {
          try {
            rec.start();
          } catch {
            // Ignore already started
          }
        }, 600);
      }
    };

    try {
      rec.start();
      wakeRecRef.current = rec;
      setWakeWordStatus('listening');
    } catch {
      setWakeWordStatus('off');
    }

    return () => {
      cancelled = true;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
      wakeRecRef.current = null;
    };
  }, [
    dbState.settings.wakeWordEnabled,
    dbState.settings.languagePreference,
    sessionActive,
    startLiveSession,
  ]);

  // Orb Tap Handler
  const handleOrbTap = () => {
    if (isSpeakingRef.current) {
      audioEngine.interruptPlayback();
      if (sessionActive) setOrbState('listening');
      return;
    }
    if (sessionActive) {
      void stopLiveSession();
    } else {
      void startLiveSession();
    }
  };

  // Standard Turn / Quick Command Submission
  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickText.trim();
    if (!text) return;

    // If Live session is active, inject directly into the live session!
    if (sessionActive && wsRef.current?.readyState === WebSocket.OPEN) {
      setUserCaption(text);
      setQuickText('');
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
      return;
    }

    setQuickText('');
    setUserCaption(text);
    setPawanCaption('');
    setErrorBanner(null);
    setCitations([]);
    setTurnBusy(true);
    setOrbState('thinking');

    try {
      const history = dbState.conversations
        .slice(0, 6)
        .reverse()
        .map((c) => ({
          role: c.role === 'pawan' ? 'model' : 'user',
          text: c.text,
        }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history, generateAudio: true }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Request failed.');
        setOrbState('error');
        return;
      }

      setPawanCaption(data.reply || '');
      if (Array.isArray(data.pendingActions) && data.pendingActions.length > 0) {
        setPendingActions((prev) => [...data.pendingActions, ...prev].slice(0, 4));
      }
      if (Array.isArray(data.citations) && data.citations.length > 0) {
        setCitations(data.citations);
      }
      if (data.state) setDbState(data.state);

      if (data.audioWavBase64) {
        await audioEngine.playWavBase64(data.audioWavBase64);
      } else if (data.reply) {
        setOrbState('speaking');
        speakWithBrowserFallback(
          data.reply,
          dbState.settings.languagePreference,
          dbState.settings.speakingSpeed,
          dbState.settings.volume
        );
        setTimeout(() => setOrbState('idle'), Math.min(8000, Math.max(2000, data.reply.length * 60)));
      } else {
        setOrbState('idle');
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Network error.');
      setOrbState('error');
    } finally {
      setTurnBusy(false);
    }
  };

  // Settings & API Mutations
  const handleUpdateSettings = async (patch: Partial<PawanSettings>) => {
    setDbState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.state) setDbState(data.state);
    }
  };

  const handlePreviewVoice = async () => {
    const sample =
      dbState.settings.languagePreference === 'mr-IN'
        ? 'नमस्कार Pawan Boss! मी पवन, तुमची पर्सनल एआय असिस्टंट तयार आहे.'
        : dbState.settings.languagePreference === 'en-IN'
          ? 'Hello Pawan Boss! I am Pawan, your personal voice assistant, ready whenever you are.'
          : 'नमस्ते Pawan Boss! मैं पवन, आपकी पर्सनल एआई असिस्टंट बिल्कुल तैयार हूँ। बताइए क्या काम है?';

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sample, voiceName: dbState.settings.voiceName }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.audioWavBase64) {
          await audioEngine.playWavBase64(data.audioWavBase64);
          return;
        }
      }
    } catch {
      // Fallback below
    }
    speakWithBrowserFallback(
      sample,
      dbState.settings.languagePreference,
      dbState.settings.speakingSpeed,
      dbState.settings.volume
    );
  };

  const statusHeadline =
    orbState === 'listening'
      ? 'Listening · Speak naturally in Hindi, Marathi or English'
      : orbState === 'thinking'
        ? toolBanner || 'Thinking · Processing request...'
        : orbState === 'speaking'
          ? 'Speaking · Tap orb to interrupt'
          : orbState === 'error'
            ? 'Connection or Permission Alert'
            : wakeWordStatus === 'listening'
              ? 'Standby · Say "Hey Pawan" or tap the orb'
              : 'Idle · Tap the orb to start Audio-to-Audio conversation';

  return (
    <div className="min-h-screen bg-[#050711] text-slate-100 flex flex-col">
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 border-b border-white/[0.08] bg-[#050711]/90 backdrop-blur-md flex items-center justify-between gap-8">
        <a
          href="#voice"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('voice');
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          PAWAN AI BOSS
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {(
            [
              { id: 'voice', label: 'Voice' },
              { id: 'assistant', label: 'Assistant' },
              { id: 'smarthome', label: 'Smart Home' },
              { id: 'android', label: 'Android Studio' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                activeTab === nav.id
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-100 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-cyan-400" />
            Settings
          </button>
        </div>
      </header>

      {/* Active Timer / Alarm Alert Banner */}
      {activeAlert && (
        <div className="mx-auto mt-3 w-full max-w-2xl px-4">
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-violet-600/25 border border-violet-400/50 text-sm text-white">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="font-medium">{activeAlert.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveAlert(null)}
              className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeTab === 'voice' && (
          <div className="flex-1 flex flex-col items-center justify-between px-4 sm:px-6 pt-6 pb-28 md:pb-10 max-w-4xl mx-auto w-full">
            {/* Subtle Unboxed Context Metadata */}
            <div className="text-center space-y-1">
              <div className="text-xs text-slate-400 flex flex-wrap items-center justify-center gap-2">
                <span>Personal Assistant for Pawan Boss</span>
                <span aria-hidden="true">·</span>
                <span>{connectionLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{isOnline ? 'Online' : 'Offline'}</span>
                {batteryLevel !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Battery {batteryLevel}%</span>
                  </>
                )}
              </div>
            </div>

            {/* Central Orb + Status + Live Captions */}
            <div className="flex flex-col items-center justify-center my-auto py-4 w-full space-y-5">
              <PawanOrbCanvas
                orbState={orbState}
                audioEngine={audioEngine}
                onOrbClick={handleOrbTap}
                ariaLabel={
                  sessionActive
                    ? 'Active voice session. Tap to interrupt or stop.'
                    : 'Start real-time voice conversation with Pawan'
                }
              />

              <div className="text-center max-w-xl space-y-2 px-2">
                <p
                  className={`text-sm font-medium ${
                    orbState === 'error' ? 'text-rose-300' : 'text-cyan-300'
                  }`}
                >
                  {statusHeadline}
                </p>

                {userCaption && (
                  <p className="text-sm text-slate-400 italic">“{userCaption}”</p>
                )}

                {pawanCaption && (
                  <p className="text-base sm:text-lg text-slate-100 font-medium leading-relaxed">
                    {pawanCaption}
                  </p>
                )}
              </div>

              {/* Error Banner */}
              {errorBanner && (
                <div className="w-full max-w-lg rounded-2xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-xs text-rose-200 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{errorBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setOrbState('idle');
                    }}
                    aria-label="Dismiss error"
                    className="text-rose-300 hover:text-white shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Search Citations */}
              {citations.length > 0 && (
                <div className="w-full max-w-lg rounded-2xl bg-[#0B1022] border border-white/10 p-4 space-y-2">
                  <div className="text-xs font-medium text-slate-400">Verified Web Sources</div>
                  <ul className="space-y-1.5">
                    {citations.map((c, idx) => (
                      <li key={idx}>
                        <a
                          href={c.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1.5 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{c.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Pending Confirmation Action Cards (WhatsApp / Email / Call / App) */}
              {pendingActions.length > 0 && (
                <div className="w-full max-w-lg space-y-2.5">
                  {pendingActions.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-2xl bg-[#0B1022] border border-violet-400/35 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white">{act.title}</div>
                          <p className="text-xs text-slate-300 mt-1 whitespace-pre-wrap">
                            {act.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingActions((prev) => prev.filter((p) => p.id !== act.id))
                          }
                          aria-label="Dismiss action"
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {act.actionUrl && (
                          <a
                            href={act.actionUrl}
                            target={act.type === 'call' || act.type === 'email' ? undefined : '_blank'}
                            rel="noopener noreferrer"
                            onClick={() =>
                              setPendingActions((prev) => prev.filter((p) => p.id !== act.id))
                            }
                            className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm & Open
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPendingActions((prev) => prev.filter((p) => p.id !== act.id))
                          }
                          className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Quick Text Input Drawer (Only when toggled) */}
            {quickInputOpen && (
              <form
                onSubmit={handleQuickSend}
                className="w-full max-w-xl mb-4 flex items-center gap-2 p-2 rounded-2xl bg-[#0B1022] border border-white/15"
              >
                <input
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder="Type a command for Pawan (Hindi, Marathi, or English)..."
                  className="flex-1 h-11 px-3 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={turnBusy || !quickText.trim()}
                  aria-label="Send command"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* Primary Voice Control Dock (Thumb-Zone) */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={sessionActive ? stopLiveSession : startLiveSession}
                className={`min-h-[48px] px-6 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
                  sessionActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-violet-600 hover:bg-violet-500 text-white'
                }`}
              >
                {sessionActive ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    End Voice Session
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    {micActive ? 'Listening' : 'Start Conversation'}
                  </>
                )}
              </button>

              {orbState === 'speaking' && (
                <button
                  type="button"
                  onClick={() => audioEngine.interruptPlayback()}
                  className="min-h-[48px] px-4 py-3 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <VolumeX className="w-4 h-4" />
                  Interrupt
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  void handleUpdateSettings({ wakeWordEnabled: !dbState.settings.wakeWordEnabled })
                }
                aria-pressed={dbState.settings.wakeWordEnabled}
                className={`min-h-[48px] px-4 py-3 rounded-2xl border text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  dbState.settings.wakeWordEnabled
                    ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                    : 'bg-[#0B1022] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Radio className="w-4 h-4" />
                Hey Pawan: {dbState.settings.wakeWordEnabled ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => setQuickInputOpen((v) => !v)}
                aria-expanded={quickInputOpen}
                aria-label="Toggle quick text command bar"
                className={`min-h-[48px] min-w-[48px] px-4 py-3 rounded-2xl border text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  quickInputOpen
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'bg-[#0B1022] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Keyboard className="w-4 h-4" />
                Type
              </button>

              <PWAInstallButton variant="compact" />
            </div>

            {!isOnline && (
              <div className="mt-3 px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200">
                Offline Mode — Cached interface active. Live voice requires internet.
              </div>
            )}
          </div>
        )}

        {activeTab === 'assistant' && (
          <AssistantHubView
            state={dbState}
            onRefreshState={refreshState}
            onCreateReminder={async (title, dateTime) => {
              const res = await fetch('/api/reminders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, dateTime }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onToggleReminder={async (id, completed) => {
              const res = await fetch(`/api/reminders/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ completed }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteReminder={async (id) => {
              const res = await fetch(`/api/reminders/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onCreateAlarm={async (time, label) => {
              const res = await fetch('/api/alarms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ time, label }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onToggleAlarm={async (id) => {
              const res = await fetch(`/api/alarms/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteAlarm={async (id) => {
              const res = await fetch(`/api/alarms/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onCreateTimer={async (durationSeconds, label) => {
              const res = await fetch('/api/timers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ durationSeconds, label }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteTimer={async (id) => {
              const res = await fetch(`/api/timers/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onCreateEvent={async (title, dateTime, notes) => {
              const res = await fetch('/api/events', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, dateTime, notes }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteEvent={async (id) => {
              const res = await fetch(`/api/events/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onSaveMemory={async (category, key, content) => {
              const res = await fetch('/api/memories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ category, key, content }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onUpdateMemory={async (id, content) => {
              const res = await fetch(`/api/memories/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content }),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteMemory={async (id) => {
              const res = await fetch(`/api/memories/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onCreateContact={async (contact) => {
              const res = await fetch('/api/contacts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(contact),
              });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onDeleteContact={async (id) => {
              const res = await fetch(`/api/contacts/${id}`, { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onClearConversations={async () => {
              const res = await fetch('/api/conversations', { method: 'DELETE' });
              if (res.ok) setDbState((await res.json()).state);
            }}
          />
        )}

        {activeTab === 'smarthome' && (
          <SmartHomeView
            smartHome={dbState.smartHome}
            onConnect={async (homeAssistantUrl, accessToken) => {
              const res = await fetch('/api/smart-home/connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ homeAssistantUrl, accessToken }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Connection failed');
              if (data.state) setDbState(data.state);
            }}
            onDisconnect={async () => {
              const res = await fetch('/api/smart-home/disconnect', { method: 'POST' });
              if (res.ok) setDbState((await res.json()).state);
            }}
            onControlDevice={async (deviceName, action) => {
              const res = await fetch('/api/smart-home/control', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ deviceName, action }),
              });
              const data = await res.json();
              if (data.state) setDbState(data.state);
            }}
          />
        )}

        {activeTab === 'android' && <AndroidStudioView />}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#050711]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-4 items-center"
      >
        {(
          [
            { id: 'voice', label: 'Voice', Icon: Sparkles },
            { id: 'assistant', label: 'Hub', Icon: CalendarClock },
            { id: 'smarthome', label: 'Home', Icon: Home },
            { id: 'android', label: 'Android', Icon: Smartphone },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              activeTab === id ? 'text-cyan-300' : 'text-slate-400'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Subtle Desktop About Footer */}
      <footer className="hidden md:flex items-center justify-between px-8 py-3 border-t border-white/[0.05] text-xs text-slate-500">
        <span>PAWAN AI BOSS — Personal AI Assistant for Pawan Boss</span>
        <span>Created for Pawan Boss | @PawanVlogs-d9b</span>
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={dbState.settings}
        onUpdateSettings={handleUpdateSettings}
        onTestVoice={handlePreviewVoice}
      />
    </div>
  );
}
