'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square, Trash2 } from 'lucide-react';

interface VoiceRecorderProps {
  onRecorded: (blob: Blob | null, url: string | null) => void;
  existingUrl: string | null;
}

const MAX_SECONDS = 15;

function pickSupportedMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Continue trying next MIME candidate
    }
  }
  return '';
}

function formatSec(sec: number): string {
  return `00:${String(Math.min(MAX_SECONDS, Math.max(0, sec))).padStart(2, '0')}`;
}

export default function VoiceRecorder({ onRecorded, existingUrl }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null;
    }
    setLevel(0);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      cleanupMedia();
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        cleanupMedia();
      }
    } else {
      cleanupMedia();
    }
    if (mountedRef.current) setIsRecording(false);
  };

  const startRecording = async () => {
    setError(null);

    if (typeof window === 'undefined') return;
    if (!window.isSecureContext) {
      setError('Microphone recording requires HTTPS (or localhost).');
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setError('This browser does not support audio recording.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('MediaRecorder is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      chunksRef.current = [];

      // Live volume meter via AnalyserNode
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          const tickLevel = () => {
            if (!mountedRef.current || !audioCtxRef.current) return;
            analyser.getByteTimeDomainData(data);
            let maxDev = 0;
            for (let i = 0; i < data.length; i++) {
              const dev = Math.abs(data[i] - 128) / 128;
              if (dev > maxDev) maxDev = dev;
            }
            setLevel(Math.min(1, maxDev * 2.8));
            rafRef.current = requestAnimationFrame(tickLevel);
          };
          rafRef.current = requestAnimationFrame(tickLevel);
        }
      } catch {
        // Non-fatal: continue recording without meter
      }

      const selectedMime = pickSupportedMime();
      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onerror = () => {
        cleanupMedia();
        if (mountedRef.current) {
          setIsRecording(false);
          setError('Recording error occurred. Please try again.');
        }
      };

      recorder.onstop = () => {
        const outMime = recorder.mimeType || selectedMime || 'audio/webm';
        cleanupMedia();
        if (!mountedRef.current) return;
        const blob = new Blob(chunksRef.current, { type: outMime });
        if (blob.size === 0) {
          setError('No audio captured. Check your microphone input.');
          return;
        }
        if (existingUrl) URL.revokeObjectURL(existingUrl);
        const url = URL.createObjectURL(blob);
        onRecorded(blob, url);
      };

      recorder.start(250);
      setSeconds(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_SECONDS) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupMedia();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Microphone permission denied. Enable mic access in browser settings.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone detected on this device.');
      } else if (name === 'NotReadableError') {
        setError('Microphone is busy or in use by another app.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not start microphone.');
      }
    }
  };

  const clearRecording = () => {
    if (existingUrl) URL.revokeObjectURL(existingUrl);
    setSeconds(0);
    setError(null);
    onRecorded(null, null);
  };

  if (existingUrl && !isRecording) {
    return (
      <div className="space-y-2 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] p-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-rose-200/90">
          <span>Whisper note ready ({formatSec(seconds || MAX_SECONDS)})</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void startRecording()}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/15 px-2 py-0.5 text-[10px] text-white/80 transition"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              Re-record
            </button>
            <button
              type="button"
              onClick={clearRecording}
              aria-label="Remove voice note"
              className="p-1 rounded-md text-white/55 hover:text-white hover:bg-white/10 transition"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
        <audio
          controls
          src={existingUrl}
          className="w-full h-8 opacity-90"
          style={{ colorScheme: 'dark' }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {isRecording ? (
        <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-rose-100">
            <span className="flex items-center gap-2 font-medium">
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
              Recording whisper
            </span>
            <span className="font-mono text-[11px] text-rose-200">
              {formatSec(seconds)} / {formatSec(MAX_SECONDS)}
            </span>
          </div>
          {/* Live mini volume meter */}
          <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-300 transition-[width] duration-75"
              style={{ width: `${Math.max(6, Math.round(level * 100))}%` }}
            />
          </div>
          <button
            type="button"
            onClick={stopRecording}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/40 py-1.5 text-[11px] font-medium text-white transition"
          >
            <Square className="w-3 h-3 fill-current" />
            Stop & Preview
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void startRecording()}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05] py-2 text-[11px] text-white/75 hover:text-white transition"
        >
          <Mic className="w-3.5 h-3.5 text-rose-300" />
          <span>Record whisper note (max {MAX_SECONDS}s)</span>
        </button>
      )}
      {error && (
        <p className="text-[11px] text-rose-300 leading-snug px-1" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
