'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Scissors, Square, Trash2 } from 'lucide-react';

interface VoiceRecorderProps {
  onRecorded: (blob: Blob | null, url: string | null) => void;
  existingUrl: string | null;
  onBusyChange?: (busy: boolean) => void;
}

type Stage = 'idle' | 'permission' | 'countdown' | 'recording' | 'processing' | 'review';
const MAX_SECONDS = 15;
const MIN_SECONDS = 0.2;
const action = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200';

function pickSupportedMime() {
  return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported?.(type));
}

function makeVoiceWav(buffer: AudioBuffer, start: number, end: number): Blob {
  const { sampleRate } = buffer;
  const offset = Math.max(0, Math.min(buffer.length - 1, Math.round(start * sampleRate)));
  const length = Math.max(1, Math.min(buffer.length - offset, MAX_SECONDS * sampleRate, Math.round(end * sampleRate) - offset));
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const samples = new Float32Array(length);
  let peak = 0;
  let squares = 0;
  for (let i = 0; i < length; i++) {
    const sample = channels.reduce((sum, channel) => sum + channel[offset + i], 0) / channels.length;
    samples[i] = sample;
    peak = Math.max(peak, Math.abs(sample));
    squares += sample * sample;
  }
  const rms = Math.sqrt(squares / length);
  const gain = Math.min(peak > 0 ? 0.88 / peak : 1, rms > 0.008 ? Math.min(2.5, Math.max(0.55, 0.2 / rms)) : 1);
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const tag = (at: number, text: string) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  tag(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, length * 2, true);
  const fadeSamples = sampleRate * 0.006;
  for (let i = 0; i < length; i++) {
    const fade = Math.min(1, i / fadeSamples, (length - 1 - i) / fadeSamples);
    view.setInt16(44 + i * 2, Math.round(samples[i] * gain * fade * 32767), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

function formatSec(seconds: number) {
  return `${seconds.toFixed(1)} s`;
}

function release(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function VoiceRecorder({ onRecorded, existingUrl, onBusyChange }: VoiceRecorderProps) {
  const [stage, setStage] = useState<Stage>('idle');
  const [count, setCount] = useState(3);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const [take, setTake] = useState<AudioBuffer | null>(null);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [preview, setPreview] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const busyRef = useRef(onBusyChange);
  const job = useRef(0);
  const mounted = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timer = useRef<number | null>(null);
  const animation = useRef<number | null>(null);

  const stopTimers = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    timer.current = null;
    animation.current = null;
  };

  const cleanup = () => {
    stopTimers();
    release(streamRef.current);
    streamRef.current = null;
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  };

  const cancelJob = () => {
    job.current++;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    cleanup();
  };

  const busy = stage !== 'idle';
  useEffect(() => {
    busyRef.current = onBusyChange;
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelJob();
      busyRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    if (!preview) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(preview);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [preview]);

  const discardDraft = () => {
    cancelJob();
    setStage('idle');
    setTake(null);
    setPreview(null);
    setError('');
  };

  const stop = () => {
    if (recorderRef.current?.state === 'recording') {
      setStage('processing');
      stopTimers();
      recorderRef.current.stop();
    }
  };

  const start = async () => {
    setError('');
    if (!window.isSecureContext) return setError('Open Bloom over HTTPS to record a voice note.');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return setError('This browser cannot record notes. Try another browser or upload an audio file.');
    }
    const legacyAudio = window as Window & { webkitAudioContext?: typeof AudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
    const DecodeContext = window.OfflineAudioContext || legacyAudio.webkitOfflineAudioContext;
    if (!DecodeContext) return setError('This browser cannot prepare voice notes. Try another browser or upload an audio file.');

    cancelJob();
    const id = job.current;
    const isCurrent = () => mounted.current && job.current === id;
    setStage('permission');
    setTake(null);
    setPreview(null);
    setLevel(0);
    setSeconds(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!isCurrent()) return release(stream);
      streamRef.current = stream;
      const mimeType = pickSupportedMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => {
        if (!isCurrent()) return;
        cancelJob();
        setStage('idle');
        setError('Recording stopped unexpectedly. Check your microphone and try again.');
      };
      recorder.onstop = async () => {
        cleanup();
        recorderRef.current = null;
        if (!isCurrent()) return;
        setStage('processing');
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || '' });
          if (!blob.size) throw new Error('empty');
          const decoder = new DecodeContext(1, 1, 24000);
          const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
          if (!isCurrent()) return;
          const duration = Math.min(decoded.duration, MAX_SECONDS);
          if (duration < MIN_SECONDS) throw new Error('short');
          setTake(decoded);
          setTrim({ start: 0, end: duration });
          setPreview(makeVoiceWav(decoded, 0, duration));
          setStage('review');
        } catch (failure) {
          if (!isCurrent()) return;
          setStage('idle');
          setError(failure instanceof Error && ['short', 'empty'].includes(failure.message)
            ? 'No usable audio was captured. Speak for at least a second and try again.'
            : 'This recording could not be prepared. Try another browser or upload an audio file.');
        }
      };

      let analyser: AnalyserNode | undefined;
      try {
        const AudioCtx = window.AudioContext || legacyAudio.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          ctx.createMediaStreamSource(stream).connect(analyser);
          void ctx.resume().catch(() => {});
        }
      } catch {
        // The meter can be unavailable even when recording works.
      }

      const cue = (remaining: number) => {
        if (!isCurrent()) return;
        if (remaining > 0) {
          setCount(remaining);
          setStage('countdown');
          timer.current = window.setTimeout(() => cue(remaining - 1), 1000);
          return;
        }
        try {
          recorder.start(250);
        } catch {
          cancelJob();
          setStage('idle');
          setError('Could not start recording. Reconnect your microphone and try again.');
          return;
        }
        setStage('recording');
        const startedAt = performance.now();
        const meter = new Uint8Array(256);
        let lastUpdate = 0;
        const tick = (now: number) => {
          if (!isCurrent() || recorder.state !== 'recording') return;
          if (now - lastUpdate >= 66) {
            lastUpdate = now;
            setSeconds(Math.min(MAX_SECONDS, (now - startedAt) / 1000));
            if (analyser) {
              analyser.getByteTimeDomainData(meter);
              const rms = Math.sqrt(meter.reduce((sum, sample) => sum + ((sample - 128) / 128) ** 2, 0) / meter.length);
              setLevel(Math.min(1, rms * 5));
            }
          }
          animation.current = requestAnimationFrame(tick);
        };
        animation.current = requestAnimationFrame(tick);
        timer.current = window.setTimeout(stop, MAX_SECONDS * 1000);
      };
      cue(3);
    } catch (failure) {
      if (!isCurrent()) return;
      cleanup();
      setStage('idle');
      const name = failure instanceof Error ? failure.name : '';
      if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name)) {
        setError('Microphone access is blocked. Allow it in your browser’s site settings, then try again.');
      } else if (['NotFoundError', 'DevicesNotFoundError'].includes(name)) {
        setError('No microphone found. Connect one or upload an audio file.');
      } else if (name === 'NotReadableError') {
        setError('Your microphone may be in use. Close other apps using it, then try again.');
      } else {
        setError('Could not open your microphone. Try another browser or upload an audio file.');
      }
    }
  };

  const changeTrim = (start: number, end: number) => {
    setTrim({ start, end });
    setPreview(null);
  };

  const apply = () => {
    if (!take) return;
    const blob = preview ?? makeVoiceWav(take, trim.start, trim.end);
    const url = URL.createObjectURL(blob);
    onRecorded(blob, url);
    discardDraft();
  };

  return (
    <div className="space-y-2 text-[#f5e7de]">
      {stage === 'idle' && (existingUrl ? (
        <div className="space-y-2 rounded-xl border border-[#eed8bb]/20 bg-[#24151d] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
            <span>Voice note attached</span>
            <div className="flex gap-1">
              <button type="button" className={action} onClick={() => void start()}><RotateCcw className="size-3" /> Re-record</button>
              <button type="button" className={action} onClick={() => {
                onRecorded(null, null);
                setError('');
              }} aria-label="Remove voice note"><Trash2 className="size-4" /></button>
            </div>
          </div>
          <audio controls preload="metadata" src={existingUrl} aria-label="Attached voice note" className="h-9 w-full [color-scheme:dark]" />
        </div>
      ) : (
        <button type="button" className={`${action} w-full border border-[#eed8bb]/25`} onClick={() => void start()}><Mic className="size-4 text-rose-200" /> Record voice note (up to {MAX_SECONDS}s)</button>
      ))}

      {(stage === 'permission' || stage === 'countdown' || stage === 'processing') && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#eed8bb]/20 bg-[#24151d] px-3 py-2 text-sm">
          <p role="status">{stage === 'permission' ? 'Waiting for microphone access…' : stage === 'processing' ? 'Preparing your voice note…' : <>Recording in <strong className="tabular-nums text-rose-200">{count}</strong></>}</p>
          <button type="button" className={action} onClick={discardDraft}>Cancel</button>
        </div>
      )}

      {stage === 'recording' && (
        <div className="space-y-2 rounded-xl border border-rose-300/35 bg-[#24151d] px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <p role="status" className="flex items-center gap-2"><span aria-hidden="true" className="size-2 rounded-full bg-rose-300" /> Recording</p>
            <span className="text-xs tabular-nums text-rose-100">{formatSec(seconds)} / {MAX_SECONDS} s</span>
          </div>
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-black/35">
            <div className="h-full rounded-full bg-rose-300" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <button type="button" className={`${action} w-full border border-rose-300/25`} onClick={stop}><Square className="size-3 fill-current" /> Stop and review</button>
        </div>
      )}

      {stage === 'review' && take && (
        <div className="space-y-2 rounded-xl border border-[#eed8bb]/25 bg-[#24151d] px-3 py-2.5">
          <p className="flex items-center justify-between gap-2 text-sm">Review voice note <span className="text-xs tabular-nums text-[#dbc4b4]">{formatSec(trim.end - trim.start)}</span></p>
          {preview && previewUrl && <audio key={previewUrl} controls preload="metadata" src={previewUrl} aria-label="Voice note preview" className="h-9 w-full [color-scheme:dark]" />}
          <details className="text-xs text-[#e5cfc0]">
            <summary className="min-h-8 cursor-pointer leading-8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-200"><Scissors className="mr-1 inline size-3" /> Trim recording</summary>
            <label className="grid grid-cols-[3rem_1fr_3.5rem] items-center gap-2 py-1">Start
              <input type="range" aria-label="Trim start" min={0} max={Math.max(0, trim.end - MIN_SECONDS)} step="0.01" value={trim.start} onChange={(event) => changeTrim(+event.target.value, trim.end)} className="w-full accent-rose-300" />
              <span className="text-right tabular-nums">{formatSec(trim.start)}</span>
            </label>
            <label className="grid grid-cols-[3rem_1fr_3.5rem] items-center gap-2 py-1">End
              <input type="range" aria-label="Trim end" min={trim.start + MIN_SECONDS} max={Math.min(MAX_SECONDS, take.duration)} step="0.01" value={trim.end} onChange={(event) => changeTrim(trim.start, +event.target.value)} className="w-full accent-rose-300" />
              <span className="text-right tabular-nums">{formatSec(trim.end)}</span>
            </label>
            <button type="button" onClick={() => setPreview(makeVoiceWav(take, trim.start, trim.end))} className={action}>Preview trim</button>
          </details>
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" className={`${action} bg-[#eed8bb] text-[#25151d] hover:bg-[#ffe9cf]`} onClick={apply}>Use voice note</button>
            <button type="button" className={action} onClick={() => void start()}>Re-record</button>
            <button type="button" className={action} onClick={discardDraft}>Discard take</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs leading-snug text-rose-200">{error}</p>}
    </div>
  );
}
