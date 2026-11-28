import React from 'react';
import { X, Volume2, Languages, Cpu, Radio, Database } from 'lucide-react';
import type { EngineMode, LanguagePreference, PawanSettings, VoiceName } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PawanSettings;
  onUpdateSettings: (patch: Partial<PawanSettings>) => void;
  onTestVoice: () => void;
}

const VOICES: Array<{ id: VoiceName; label: string; desc: string }> = [
  { id: 'Kore', label: 'Kore (Recommended Female)', desc: 'Warm, expressive Indian conversational tone' },
  { id: 'Zephyr', label: 'Zephyr (Bright Female)', desc: 'Crisp, energetic assistant clarity' },
  { id: 'Puck', label: 'Puck (Expressive)', desc: 'Playful, dynamic cadence' },
];

const LANGUAGES: Array<{ id: LanguagePreference; label: string }> = [
  { id: 'auto', label: 'Auto Detect (Hindi / Marathi / English)' },
  { id: 'hi-IN', label: 'Hindi (hi-IN)' },
  { id: 'mr-IN', label: 'Marathi (mr-IN)' },
  { id: 'en-IN', label: 'English (en-IN)' },
];

const ENGINE_MODES: Array<{ id: EngineMode; label: string; desc: string }> = [
  {
    id: 'live-thinking',
    label: 'Gemini 3.8 Live (Extended Thinking)',
    desc: 'Real-time Audio-to-Audio with multi-step tool planning',
  },
  {
    id: 'live-fast',
    label: 'Gemini 3.8 Live (Ultra-Low Latency)',
    desc: 'Fastest bidirectional voice stream',
  },
  {
    id: 'turn-fallback',
    label: 'Standard Turn Mode (Free Fallback)',
    desc: 'Uses Gemini 4 Hydrogen + TTS / Browser Voice',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onTestVoice,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0B1022] border border-white/10 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#0B1022]/95 backdrop-blur-md border-b border-white/10">
          <div>
            <h2 id="settings-title" className="text-lg font-semibold text-slate-100">
              Pawan Voice & Engine Settings
            </h2>
            <p className="text-xs text-slate-400">
              Developed exclusively for Pawan Boss · @PawanVlogs-d9b
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Voice Persona */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-200">
                <Volume2 className="w-4 h-4 text-cyan-400" />
                Voice Selection
              </label>
              <button
                type="button"
                onClick={onTestVoice}
                className="text-xs font-medium text-cyan-300 hover:text-cyan-200 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-400/20 transition-colors"
              >
                Preview Voice
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdateSettings({ voiceName: v.id })}
                  className={`text-left px-4 py-3 rounded-xl border transition-colors ${
                    settings.voiceName === v.id
                      ? 'bg-violet-600/20 border-violet-400/60 text-white'
                      : 'bg-white/[0.02] border-white/10 text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="text-sm font-medium">{v.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{v.desc}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Language Preference */}
          <section className="space-y-2.5">
            <label htmlFor="lang-pref" className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Languages className="w-4 h-4 text-violet-400" />
              Language Preference
            </label>
            <select
              id="lang-pref"
              value={settings.languagePreference}
              onChange={(e) =>
                onUpdateSettings({ languagePreference: e.target.value as LanguagePreference })
              }
              className="w-full h-11 px-3.5 rounded-xl bg-[#050711] border border-white/15 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </section>

          {/* Speaking Speed & Volume */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#050711] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Speaking Speed</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {settings.speakingSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.8"
                max="1.3"
                step="0.05"
                value={settings.speakingSpeed}
                onChange={(e) => onUpdateSettings({ speakingSpeed: parseFloat(e.target.value) })}
                className="w-full accent-violet-500"
              />
            </div>

            <div className="p-4 rounded-xl bg-[#050711] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Voice Volume</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.4"
                step="0.05"
                value={settings.volume}
                onChange={(e) => onUpdateSettings({ volume: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>
          </section>

          {/* AI Engine Mode */}
          <section className="space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Audio-to-Audio Provider Engine
            </label>
            <div className="grid grid-cols-1 gap-2">
              {ENGINE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ engineMode: m.id })}
                  className={`text-left px-4 py-3 rounded-xl border transition-colors ${
                    settings.engineMode === m.id
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-white'
                      : 'bg-white/[0.02] border-white/10 text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="text-sm font-medium">{m.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Wake Word & Memory Toggles */}
          <section className="space-y-3">
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#050711] border border-white/10">
              <div className="pr-4">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <Radio className="w-4 h-4 text-violet-400" />
                  Wake Word Standby ("Hey Pawan")
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Uses local browser speech recognition while this tab is active.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.wakeWordEnabled}
                onClick={() => onUpdateSettings({ wakeWordEnabled: !settings.wakeWordEnabled })}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  settings.wakeWordEnabled
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {settings.wakeWordEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="flex items-center justify-between p-4 rounded-xl bg-[#050711] border border-white/10">
              <div className="pr-4">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <Database className="w-4 h-4 text-cyan-400" />
                  Selective Memory Only
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Pawan only stores key preferences and facts, never saving every casual message permanently.
                </p>
              </div>
              <span className="text-xs font-medium text-cyan-300 whitespace-nowrap">Active</span>
            </div>
          </section>

          {/* Mobile App Install */}
          <PWAInstallButton variant="card" />

          {/* About Section */}
          <footer className="pt-4 border-t border-white/10 text-center space-y-1">
            <p className="text-xs font-medium text-slate-300">
              PAWAN AI BOSS — Personal AI Assistant for Pawan Boss
            </p>
            <p className="text-xs text-slate-500">
              Created for Pawan Boss | @PawanVlogs-d9b
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
};
