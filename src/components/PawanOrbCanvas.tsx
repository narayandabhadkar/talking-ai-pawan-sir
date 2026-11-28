import React, { useEffect, useRef } from 'react';
import type { OrbState } from '../types';
import type { LiveAudioEngine } from '../audio/liveAudioEngine';

interface PawanOrbCanvasProps {
  orbState: OrbState;
  audioEngine: LiveAudioEngine;
  onOrbClick: () => void;
  ariaLabel: string;
}

export const PawanOrbCanvas: React.FC<PawanOrbCanvasProps> = ({
  orbState,
  audioEngine,
  onOrbClick,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbState>(orbState);

  useEffect(() => {
    stateRef.current = orbState;
  }, [orbState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothedLevel = 0;
    const startTime = performance.now();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || 320;
      const height = rect.height || 320;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * 0.255;
      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.001;
      const currentState = stateRef.current;

      const inputEnergy = audioEngine.getInputEnergy();
      const outputEnergy = audioEngine.getOutputEnergy();
      const targetLevel =
        currentState === 'speaking'
          ? Math.max(0.18, outputEnergy.level)
          : currentState === 'listening'
            ? Math.max(0.08, inputEnergy.level)
            : currentState === 'thinking'
              ? 0.22
              : 0.04;

      smoothedLevel += (targetLevel - smoothedLevel) * 0.18;

      // Palette per state
      let primary = '124, 58, 237'; // violet-600
      let secondary = '34, 211, 238'; // cyan-400
      let coreLight = '196, 181, 253'; // violet-300

      if (currentState === 'listening') {
        primary = '79, 70, 229'; // indigo-600
        secondary = '56, 189, 248'; // sky-400
        coreLight = '186, 230, 253';
      } else if (currentState === 'thinking') {
        primary = '139, 92, 246'; // violet-500
        secondary = '167, 139, 250'; // violet-400
        coreLight = '233, 213, 255';
      } else if (currentState === 'speaking') {
        primary = '109, 40, 217';
        secondary = '34, 211, 238';
        coreLight = '165, 243, 252';
      } else if (currentState === 'error') {
        primary = '225, 29, 72'; // rose-600
        secondary = '245, 158, 11'; // amber-500
        coreLight = '254, 205, 211';
      }

      // 1. Ambient outer aura
      const auraRadius = baseRadius * (1.75 + smoothedLevel * 0.55 + Math.sin(t * 1.4) * 0.04);
      const auraGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.4, cx, cy, auraRadius);
      auraGrad.addColorStop(0, `rgba(${primary}, ${0.26 + smoothedLevel * 0.22})`);
      auraGrad.addColorStop(0.55, `rgba(${secondary}, ${0.09 + smoothedLevel * 0.1})`);
      auraGrad.addColorStop(1, 'rgba(5, 7, 17, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Thinking orbital rings
      if (currentState === 'thinking') {
        for (let r = 0; r < 3; r++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t * (r % 2 === 0 ? 1.3 : -1.05) + r * 1.1);
          ctx.strokeStyle = `rgba(${r === 1 ? secondary : primary}, ${0.42 - r * 0.08})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, baseRadius * (1.28 + r * 0.12), baseRadius * (1.06 + r * 0.08), 0, 0, Math.PI * 1.45);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Reactive waveform ring (listening / speaking / idle)
      const points = 72;
      const bins = currentState === 'speaking' ? outputEnergy.bins : inputEnergy.bins;
      const waveAmp =
        currentState === 'speaking'
          ? 14 + smoothedLevel * 26
          : currentState === 'listening'
            ? 8 + smoothedLevel * 24
            : currentState === 'error'
              ? 6
              : 3.5;

      const drawWaveRing = (radiusScale: number, phaseOffset: number, alpha: number, rgb: string) => {
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const binIdx = Math.floor(((i % points) / points) * (bins.length * 0.65));
          const freqVal = currentState === 'listening' || currentState === 'speaking' ? (bins[binIdx] || 0) / 255 : 0;

          const harmonic =
            Math.sin(angle * 4 + t * 2.6 + phaseOffset) * 0.5 +
            Math.cos(angle * 7 - t * 1.9 + phaseOffset) * 0.35;

          const r =
            baseRadius * radiusScale +
            (harmonic * waveAmp * 0.45 + freqVal * waveAmp);

          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
        ctx.lineWidth = 1.75;
        ctx.stroke();
      };

      drawWaveRing(1.16, 0, 0.45 + smoothedLevel * 0.3, secondary);
      drawWaveRing(1.27, 1.8, 0.25 + smoothedLevel * 0.2, primary);

      // 4. Core glass orb sphere
      const breathe = Math.sin(t * 1.8) * 2.5 + smoothedLevel * 12;
      const coreRadius = baseRadius + breathe;

      const coreGrad = ctx.createRadialGradient(
        cx - coreRadius * 0.28,
        cy - coreRadius * 0.28,
        coreRadius * 0.1,
        cx,
        cy,
        coreRadius
      );
      coreGrad.addColorStop(0, `rgba(${coreLight}, 0.92)`);
      coreGrad.addColorStop(0.35, `rgba(${secondary}, 0.65)`);
      coreGrad.addColorStop(0.75, `rgba(${primary}, 0.88)`);
      coreGrad.addColorStop(1, 'rgba(11, 16, 38, 0.96)');

      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Inner specular arc
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius * 0.96, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${coreLight}, 0.35)`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 5. Internal fluid sine ribbon when speaking or listening
      if (currentState === 'speaking' || currentState === 'listening') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, coreRadius * 0.88, 0, Math.PI * 2);
        ctx.clip();

        for (let line = 0; line < 2; line++) {
          ctx.beginPath();
          const lineAmp = 6 + smoothedLevel * (line === 0 ? 20 : 13);
          for (let x = cx - coreRadius; x <= cx + coreRadius; x += 4) {
            const norm = (x - (cx - coreRadius)) / (coreRadius * 2);
            const env = Math.sin(norm * Math.PI);
            const y =
              cy +
              Math.sin(norm * 10 + t * (4.2 + line) + line) * lineAmp * env;
            if (x === cx - coreRadius) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(255, 255, 255, ${line === 0 ? 0.55 : 0.28})`;
          ctx.lineWidth = line === 0 ? 2 : 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [audioEngine]);

  return (
    <button
      type="button"
      onClick={onOrbClick}
      aria-label={ariaLabel}
      className="group relative flex items-center justify-center w-64 h-64 sm:w-80 sm:h-80 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 transition-transform duration-200 active:scale-[0.97] cursor-pointer"
    >
      <canvas ref={canvasRef} className="w-full h-full pointer-events-none" />
    </button>
  );
};
