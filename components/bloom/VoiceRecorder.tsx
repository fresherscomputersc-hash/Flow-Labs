'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2 } from 'lucide-react';

interface VoiceRecorderProps {
  onRecorded: (blob: Blob | null, url: string | null) => void;
  existingUrl: string | null;
}

const MAX_SECONDS = 15;

export default function VoiceRecorder({ onRecorded, existingUrl }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        onRecorded(blob, url);
      };

      recorder.start();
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
    } catch {
      setError('Microphone permission denied.');
    }
  };

  const clearRecording = () => {
    if (existingUrl) URL.revokeObjectURL(existingUrl);
    setSeconds(0);
    onRecorded(null, null);
  };

  const playPreview = () => {
    if (!existingUrl) return;
    const audio = new Audio(existingUrl);
    void audio.play().catch(() => {});
  };

  if (existingUrl && !isRecording) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2">
        <button
          type="button"
          onClick={playPreview}
          className="flex items-center gap-2 text-xs text-rose-200 hover:text-white transition"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Voice note ready ({seconds || '<15'}s)</span>
        </button>
        <button
          type="button"
          onClick={clearRecording}
          aria-label="Delete voice note"
          className="p-1 rounded-lg text-white/55 hover:text-white hover:bg-white/10 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {isRecording ? (
        <button
          type="button"
          onClick={stopRecording}
          className="w-full flex items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/20 px-3 py-2 text-xs text-rose-100 transition"
        >
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
            Recording whisper...
          </span>
          <span className="flex items-center gap-2 font-mono">
            {seconds}s / {MAX_SECONDS}s
            <Square className="w-3 h-3 fill-current" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void startRecording()}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25 py-2 text-[11px] text-white/70 hover:text-white transition"
        >
          <Mic className="w-3.5 h-3.5 text-rose-300" />
          <span>Record whisper note (max {MAX_SECONDS}s)</span>
        </button>
      )}
      {error && <p className="text-[10px] text-rose-300">{error}</p>}
    </div>
  );
}
