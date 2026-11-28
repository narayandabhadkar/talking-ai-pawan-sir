import React, { useState } from 'react';
import { Lightbulb, Fan, Power, ShieldAlert, Link2, Unplug } from 'lucide-react';
import type { SmartHomeState } from '../types';

interface SmartHomeViewProps {
  smartHome: SmartHomeState;
  onConnect: (url: string, token: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onControlDevice: (deviceName: string, action: 'turn_on' | 'turn_off' | 'toggle') => Promise<void>;
}

export const SmartHomeView: React.FC<SmartHomeViewProps> = ({
  smartHome,
  onConnect,
  onDisconnect,
  onControlDevice,
}) => {
  const [url, setUrl] = useState(smartHome.homeAssistantUrl || '');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await onConnect(url, token);
      setToken('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect Home Assistant.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pb-28 pt-4 space-y-6">
      <div className="border-b border-white/10 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">
            Smart Home Control
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Real Home Assistant REST integration — Pawan only confirms changes verified by your hub.
          </p>
        </div>
        <div className="text-xs font-medium text-slate-300">
          Status: {smartHome.connected ? 'Connected to Home Assistant' : 'Not Connected'}
        </div>
      </div>

      {/* Pairing Panel */}
      <section className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Link2 className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Home Assistant Connection</h2>
          </div>
          {smartHome.connected && (
            <button
              type="button"
              onClick={onDisconnect}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-200 flex items-center gap-1.5 transition-colors"
            >
              <Unplug className="w-3.5 h-3.5" />
              Disconnect
            </button>
          )}
        </div>

        <form onSubmit={handleConnect} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-home-assistant.ui.nabu.casa"
            required
            className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Long-Lived Access Token"
            required
            className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
          >
            {busy ? 'Verifying...' : 'Pair & Sync Devices'}
          </button>
        </form>

        {(errorMsg || smartHome.lastError) && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{errorMsg || smartHome.lastError}</span>
          </div>
        )}
      </section>

      {/* Devices Grid */}
      {!smartHome.connected ? (
        <div className="rounded-2xl bg-[#0B1022] border border-white/10 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-200">No physical smart home hub paired yet.</p>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Enter your reachable Home Assistant server URL and Long-Lived Access Token above to sync lights, fans, switches, and climate devices for voice control.
          </p>
        </div>
      ) : smartHome.devices.length === 0 ? (
        <div className="rounded-2xl bg-[#0B1022] border border-white/10 p-8 text-center">
          <p className="text-sm text-slate-400">
            Connected to Home Assistant, but no light, fan, switch, or climate entities were found.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {smartHome.devices.map((dev) => {
            const Icon = dev.type === 'light' ? Lightbulb : dev.type === 'fan' ? Fan : Power;
            const isOn = dev.state === 'on';
            return (
              <div
                key={dev.id}
                className="p-4 rounded-2xl bg-[#0B1022] border border-white/10 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isOn ? 'bg-cyan-500/20 text-cyan-300' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{dev.name}</div>
                    <div className="text-xs text-slate-400 truncate font-mono">
                      {dev.entityId} · {isOn ? 'ON' : 'OFF'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onControlDevice(dev.entityId, 'toggle')}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                    isOn
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
                      : 'bg-white/10 hover:bg-white/15 text-slate-200'
                  }`}
                >
                  {isOn ? 'Turn Off' : 'Turn On'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
