export function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export class LiveAudioEngine {
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGain: GainNode | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private volume = 1.0;
  private playbackRate = 1.0;

  private inputFreqData = new Uint8Array(64);
  private outputFreqData = new Uint8Array(64);

  public onSpeakingStateChange?: (isSpeaking: boolean) => void;

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1.5, vol));
    if (this.outputGain && this.outputCtx) {
      this.outputGain.gain.setValueAtTime(this.volume, this.outputCtx.currentTime);
    }
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.75, Math.min(1.35, rate));
  }

  public async startCapture(onPcmBase64: (base64: string) => void): Promise<void> {
    await this.stopCapture();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.micStream = stream;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume();
    }

    this.ensureOutputContext();

    this.sourceNode = this.inputCtx.createMediaStreamSource(stream);
    this.inputAnalyser = this.inputCtx.createAnalyser();
    this.inputAnalyser.fftSize = 128;
    this.inputAnalyser.smoothingTimeConstant = 0.75;
    this.inputFreqData = new Uint8Array(this.inputAnalyser.frequencyBinCount);

    this.processorNode = this.inputCtx.createScriptProcessor(4096, 1, 1);
    this.silentGain = this.inputCtx.createGain();
    this.silentGain.gain.value = 0;

    this.sourceNode.connect(this.inputAnalyser);
    this.inputAnalyser.connect(this.processorNode);
    this.processorNode.connect(this.silentGain);
    this.silentGain.connect(this.inputCtx.destination);

    this.processorNode.onaudioprocess = (event) => {
      const channel = event.inputBuffer.getChannelData(0);
      // Resample if browser ignored 16000 request
      const actualRate = this.inputCtx?.sampleRate || 16000;
      const samples = actualRate === 16000 ? channel : this.downsampleBuffer(channel, actualRate, 16000);
      const base64 = float32ToPcm16Base64(samples);
      onPcmBase64(base64);
    };
  }

  private downsampleBuffer(buffer: Float32Array, sampleRate: number, outRate: number): Float32Array {
    if (outRate >= sampleRate) return buffer;
    const ratio = sampleRate / outRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  }

  private ensureOutputContext(): AudioContext {
    if (!this.outputCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.outputCtx = new AudioCtx({ sampleRate: 24000 });
      this.outputGain = this.outputCtx.createGain();
      this.outputGain.gain.value = this.volume;

      this.outputAnalyser = this.outputCtx.createAnalyser();
      this.outputAnalyser.fftSize = 128;
      this.outputAnalyser.smoothingTimeConstant = 0.7;
      this.outputFreqData = new Uint8Array(this.outputAnalyser.frequencyBinCount);

      this.outputGain.connect(this.outputAnalyser);
      this.outputAnalyser.connect(this.outputCtx.destination);
    }
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    return this.outputCtx;
  }

  public enqueuePcm24k(base64Audio: string): void {
    const ctx = this.ensureOutputContext();
    if (!this.outputGain) return;

    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.playbackRate;
    source.connect(this.outputGain);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.03;
    }

    const startAt = this.nextStartTime;
    const duration = buffer.duration / this.playbackRate;
    this.nextStartTime = startAt + duration;

    this.activeSources.add(source);
    this.onSpeakingStateChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingStateChange?.(false);
      }
    };

    source.start(startAt);
  }

  public async playWavBase64(wavBase64: string): Promise<void> {
    const ctx = this.ensureOutputContext();
    if (!this.outputGain) return;
    this.interruptPlayback();

    const binary = atob(wavBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = this.playbackRate;
    source.connect(this.outputGain);

    this.activeSources.add(source);
    this.onSpeakingStateChange?.(true);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingStateChange?.(false);
      }
    };
    source.start(0);
  }

  public interruptPlayback(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    this.onSpeakingStateChange?.(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public getInputEnergy(): { level: number; bins: Uint8Array } {
    if (!this.inputAnalyser) return { level: 0, bins: this.inputFreqData };
    this.inputAnalyser.getByteFrequencyData(this.inputFreqData);
    let sum = 0;
    for (let i = 0; i < this.inputFreqData.length; i++) {
      sum += this.inputFreqData[i];
    }
    const level = Math.min(1, sum / (this.inputFreqData.length * 140));
    return { level, bins: this.inputFreqData };
  }

  public getOutputEnergy(): { level: number; bins: Uint8Array } {
    if (!this.outputAnalyser || this.activeSources.size === 0) {
      return { level: 0, bins: this.outputFreqData };
    }
    this.outputAnalyser.getByteFrequencyData(this.outputFreqData);
    let sum = 0;
    for (let i = 0; i < this.outputFreqData.length; i++) {
      sum += this.outputFreqData[i];
    }
    const level = Math.min(1, sum / (this.outputFreqData.length * 130));
    return { level, bins: this.outputFreqData };
  }

  public async stopCapture(): Promise<void> {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      this.processorNode.disconnect();
      this.processorNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.silentGain) {
      this.silentGain.disconnect();
      this.silentGain = null;
    }
    this.inputAnalyser = null;

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.inputCtx) {
      try {
        await this.inputCtx.close();
      } catch {
        // Ignore close error
      }
      this.inputCtx = null;
    }
  }

  public async dispose(): Promise<void> {
    this.interruptPlayback();
    await this.stopCapture();
    if (this.outputCtx) {
      try {
        await this.outputCtx.close();
      } catch {
        // Ignore
      }
      this.outputCtx = null;
      this.outputGain = null;
      this.outputAnalyser = null;
    }
  }

  public playAlarmChime(): void {
    const ctx = this.ensureOutputContext();
    const now = ctx.currentTime;
    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.8);
    });
  }
}

export function speakWithBrowserFallback(
  text: string,
  lang: 'auto' | 'hi-IN' | 'mr-IN' | 'en-IN',
  rate = 1.0,
  volume = 1.0
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();

  const targetLang =
    lang === 'auto'
      ? /[\u0900-\u097F]/.test(text)
        ? 'hi-IN'
        : 'en-IN'
      : lang;

  utterance.lang = targetLang;
  utterance.rate = rate;
  utterance.volume = Math.min(1, volume);

  const preferredFemale =
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()) &&
        /female|swara|lekha|kalpana|heera|neerja|google हिन्दी|google/i.test(v.name)
    ) || voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));

  if (preferredFemale) {
    utterance.voice = preferredFemale;
  }
  window.speechSynthesis.speak(utterance);
}
