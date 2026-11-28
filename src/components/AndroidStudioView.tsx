import React, { useState } from 'react';
import JSZip from 'jszip';
import { Copy, Check, Download, ShieldCheck, Smartphone, FolderArchive } from 'lucide-react';
import { ANDROID_PROJECT_FILES } from '../data/androidSourceBlueprint';
import { PWAInstallButton } from './PWAInstallButton';

export const AndroidStudioView: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState(ANDROID_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);

  const activeFile =
    ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) || ANDROID_PROJECT_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.moduleName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const liveRelayUrl = `${wsProto}//${window.location.host}/live`;

      for (const file of ANDROID_PROJECT_FILES) {
        const content =
          file.path === 'app/build.gradle.kts'
            ? file.code.replace('wss://your-server.example/live', liveRelayUrl)
            : file.code;
        zip.file(file.path, content);
      }

      zip.file(
        'README.md',
        `# PAWAN AI BOSS — Android Project\n\nOwner: Pawan Boss (@PawanVlogs-d9b)\nLive WebSocket Relay: ${liveRelayUrl}\n\n## Option A: Build APK Online WITHOUT Android Studio (Free via GitHub Actions)\n1. Create a free repository on GitHub (even from your mobile browser).\n2. Upload all extracted files from this ZIP (make sure \`.github/workflows/build-apk.yml\` is included).\n3. Open the **Actions** tab in GitHub -> run **Build PAWAN AI BOSS APK**.\n4. Download **PAWAN-AI-BOSS-debug-apk** (\`app-debug.apk\`) directly onto your phone.\n\n## Option B: Build in Android Studio\n1. Open this extracted folder in Android Studio.\n2. Sync Gradle and click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.\n`
      );

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pawan-ai-boss-android.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pb-28 pt-4 space-y-6">
      <div className="border-b border-white/10 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">
            Mobile & Android Studio Build
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Install immediately on your phone or export the full Kotlin + Jetpack Compose project ZIP (com.pawanboss.ai).
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={zipping}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <FolderArchive className="w-4 h-4" />
          {zipping ? 'Bundling ZIP...' : 'Download Android Project (.zip)'}
        </button>
      </div>

      {/* Instant Phone Install Card */}
      <PWAInstallButton variant="card" />

      {/* Honest Android Platform Restrictions & Setup Notes */}
      <section className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300">
        <div className="space-y-1">
          <div className="font-semibold text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            Background Listening Rules
          </div>
          <p className="text-slate-400 leading-relaxed">
            Android 14+ requires an explicit <code className="text-cyan-300">FOREGROUND_SERVICE_MICROPHONE</code> with a persistent notification and visible Stop action. Unrestricted hidden mic listening is blocked by Android OS.
          </p>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-white flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-violet-400" />
            App Control & Security
          </div>
          <p className="text-slate-400 leading-relaxed">
            Android allows launching apps via PackageManager intents and dialing via <code className="text-cyan-300">ACTION_DIAL</code>, while force-closing third-party apps or silently sending WhatsApp messages requires explicit user confirmation.
          </p>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-white">Pre-Wired Relay URL</div>
          <p className="text-slate-400 leading-relaxed">
            The exported ZIP automatically configures <code className="text-cyan-300">PAWAN_BACKEND_WS_URL</code> to connect <code className="text-cyan-300">LiveAudioSessionManager.kt</code> straight to this server without bundling API keys into your APK.
          </p>
        </div>
      </section>

      {/* Code Browser */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
        <aside className="rounded-2xl bg-[#0B1022] border border-white/10 p-3 space-y-1 max-h-[580px] overflow-y-auto">
          {ANDROID_PROJECT_FILES.map((file) => (
            <button
              key={file.path}
              type="button"
              onClick={() => setSelectedPath(file.path)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl transition-colors ${
                file.path === activeFile.path
                  ? 'bg-violet-600/25 border border-violet-400/40 text-white'
                  : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <div className="text-xs font-semibold truncate">{file.moduleName}</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{file.category}</div>
            </button>
          ))}
        </aside>

        <section className="rounded-2xl bg-[#0B1022] border border-white/10 overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white font-mono truncate">
                {activeFile.path}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{activeFile.summary}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-cyan-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="min-h-[40px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-200 overflow-auto max-h-[500px] leading-relaxed bg-[#050711]">
            <code>{activeFile.code}</code>
          </pre>
        </section>
      </div>
    </div>
  );
};
