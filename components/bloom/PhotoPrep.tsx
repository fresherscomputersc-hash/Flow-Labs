'use client';

import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Crop, Eye, ImagePlus, X } from 'lucide-react';
import type { PhotoSubject } from '@/lib/bloom-data';

interface PhotoPrepProps {
  file: File | null;
  subject?: PhotoSubject;
  onApply: (croppedFile: File) => void;
  onCancel: () => void;
}

const control = 'min-h-10 rounded-lg px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#eed8bb]';
const clampPan = (value: number) => Math.max(-100, Math.min(100, value));
const aspectFor = (subject: PhotoSubject) => (subject === 'eye' ? 2.8 : 4 / 5);

function cropBounds(imageWidth: number, imageHeight: number, zoom: number, panX: number, panY: number, aspect: number) {
  const height = Math.min(imageHeight, imageWidth / aspect) / zoom;
  const width = height * aspect;
  return {
    x: (imageWidth - width) * (clampPan(panX) + 100) / 200,
    y: (imageHeight - height) * (clampPan(panY) + 100) / 200,
    width,
    height,
  };
}

function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, zoom: number, x: number, y: number, contrast: boolean, aspect: number) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  const crop = cropBounds(image.naturalWidth, image.naturalHeight, zoom, x, y, aspect);
  ctx.fillStyle = '#161015';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  if (contrast) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = (data[i] - 128) * 1.16 + 128;
      data[i + 1] = (data[i + 1] - 128) * 1.16 + 128;
      data[i + 2] = (data[i + 2] - 128) * 1.16 + 128;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  return true;
}

interface PhotoPickerProps {
  label: string;
  file: File | null;
  subject?: PhotoSubject;
  onChange: (croppedFile: File | null) => void;
  inputId?: string;
}

export default function PhotoPrep(props: PhotoPrepProps | PhotoPickerProps) {
  if ('onChange' in props) return <PhotoPicker {...props} />;
  const { file, subject = 'portrait', onApply, onCancel } = props;
  return file ? <CropEditor key={`${file.name}:${file.size}:${file.lastModified}:${subject}`} file={file} subject={subject} onApply={onApply} onCancel={onCancel} /> : null;
}

function PhotoPicker({ label, file, subject = 'portrait', onChange, inputId }: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<File | null>(null);
  return (
    <div className="space-y-1">
      <p className="text-sm">{label}</p>
      <input id={inputId} ref={input} type="file" accept="image/*" hidden onChange={(event) => {
        setDraft(event.target.files?.[0] ?? null);
        event.target.value = '';
      }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => input.current?.click()} aria-label={`${file ? 'Replace' : 'Choose'} ${label.toLowerCase()}`} className={`${control} inline-flex items-center gap-2 border border-[#713f43]/35 bg-[#fcf7ed] text-[#272b23] hover:bg-[#ebdfd2]`}>
          {subject === 'eye' ? <Eye className="size-4 text-[#713f43]" /> : <ImagePlus className="size-4 text-[#713f43]" />}
          {file ? (subject === 'eye' ? 'Replace eye photo' : 'Replace photo') : (subject === 'eye' ? 'Choose eye photo' : 'Choose a photo')}
        </button>
        {file && <button type="button" onClick={() => onChange(null)} aria-label={`Remove ${label.toLowerCase()}`} className={`${control} text-[#713f43] underline underline-offset-2 hover:bg-[#ebdfd2]`}>Remove</button>}
      </div>
      {file && <p role="status" className="text-xs text-[#625e51]">{subject === 'eye' ? 'Eye close-up ready (wide 2.8:1 crop)' : 'Cropped photo ready'}</p>}
      {draft && <CropEditor file={draft} subject={subject} onCancel={() => setDraft(null)} onApply={(cropped) => { onChange(cropped); setDraft(null); }} />}
    </div>
  );
}

function CropEditor({ file, subject = 'portrait', onApply, onCancel }: PhotoPrepProps & { file: File; subject: PhotoSubject }) {
  const isEye = subject === 'eye';
  const aspect = aspectFor(subject);
  const titleId = useId();
  const instructionsId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mounted = useRef(false);
  const drag = useRef<{ id: number; fromX: number; fromY: number; panX: number; panY: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(isEye ? 1.8 : 1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [contrast, setContrast] = useState(isEye);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const previewW = isEye ? 560 : 480;
  const previewH = isEye ? 200 : 600;

  useEffect(() => {
    const dialog = dialogRef.current;
    mounted.current = true;
    dialog?.showModal();
    return () => {
      mounted.current = false;
      dialog?.close();
    };
  }, []);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) setImage(img);
      else setError('This photo has no image data. Choose a different photo.');
    };
    img.onerror = () => setError('This photo could not be opened. Try a JPEG, PNG, or WebP.');
    img.src = url;
    return () => {
      img.onload = null;
      img.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!canvasRef.current || !image) return;
    if (!drawCrop(canvasRef.current, image, zoom, pan.x, pan.y, contrast, aspect)) {
      setError('This browser cannot preview the crop. Try another browser.');
    }
  }, [aspect, contrast, image, pan.x, pan.y, zoom]);

  const apply = async () => {
    if (!image || saving) return;
    setSaving(true);
    setError('');
    try {
      const output = document.createElement('canvas');
      output.width = isEye ? 1120 : 960;
      output.height = isEye ? 400 : 1200;
      if (!drawCrop(output, image, zoom, pan.x, pan.y, contrast, aspect)) throw new Error('Canvas unavailable');
      const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw new Error('Crop export failed');
      if (mounted.current) onApply(new File([blob], isEye ? 'bloom-eye.jpg' : 'bloom-portrait.jpg', { type: 'image/jpeg' }));
    } catch {
      if (mounted.current) setError('Could not save this crop. Try again or choose a different photo.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!image || drag.current?.id !== event.pointerId) return;
    const { fromX, fromY, panX, panY } = drag.current;
    const rect = event.currentTarget.getBoundingClientRect();
    const crop = cropBounds(image.naturalWidth, image.naturalHeight, zoom, panX, panY, aspect);
    setPan({
      x: clampPan(panX - (event.clientX - fromX) * crop.width / rect.width * 200 / Math.max(1, image.naturalWidth - crop.width)),
      y: clampPan(panY - (event.clientY - fromY) * crop.height / rect.height * 200 / Math.max(1, image.naturalHeight - crop.height)),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={instructionsId}
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(32rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-[#eed8bb]/25 bg-[#191117] p-4 text-[#f7e9dd] shadow-2xl backdrop:bg-[#0a0609]/85 sm:p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 id={titleId} className="font-serif text-2xl">{isEye ? 'Frame the eye' : 'Crop your photo'}</h2>
          <p id={instructionsId} className="mt-1 text-sm leading-snug text-[#e0cbbb]">
            {isEye
              ? 'Zoom tightly and center the iris inside the guide so the eye prints sharp in Braille or dots.'
              : 'Center the face inside the 4:5 frame. Use the sliders or drag the photo.'}
          </p>
        </div>
        <button type="button" onClick={onCancel} aria-label="Close photo crop" className={`${control} shrink-0 hover:bg-white/10`}><X className="size-4" /></button>
      </header>
      {image ? (
        <div className={`relative mx-auto my-4 overflow-hidden rounded-sm border border-[#eed8bb]/50 bg-[#100b0f] ${isEye ? 'w-full' : 'w-[min(100%,15rem,36dvh)]'}`}>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={isEye ? 'Preview of the cropped eye close-up' : 'Preview of the cropped photo'}
            width={previewW}
            height={previewH}
            className="block h-auto w-full touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id: event.pointerId, fromX: event.clientX, fromY: event.clientY, panX: pan.x, panY: pan.y };
            }}
            onPointerMove={move}
            onLostPointerCapture={() => { drag.current = null; }}
          />
          {isEye ? (
            <svg viewBox="0 0 280 100" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
              <path d="M 18 50 Q 140 -6 262 50 Q 140 106 18 50 Z" fill="none" stroke="rgba(238,216,187,0.68)" strokeWidth="1.2" strokeDasharray="4 3" />
              <circle cx="140" cy="50" r="24" fill="none" stroke="rgba(238,216,187,0.75)" strokeWidth="1.2" />
              <circle cx="140" cy="50" r="9" fill="none" stroke="rgba(238,216,187,0.45)" strokeWidth="1" />
            </svg>
          ) : (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 [&>span]:border [&>span]:border-white/20">
              {Array.from({ length: 9 }, (_, i) => <span key={i} />)}
            </div>
          )}
        </div>
      ) : !error && <p role="status" className="py-8 text-center text-sm text-[#e0cbbb]">Opening photo…</p>}
      {image && (
        <fieldset disabled={saving} className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <label className="grid grid-cols-[auto_1fr] items-center gap-3 text-sm sm:col-span-2">
            <span>Zoom</span>
            <input type="range" min="1" max={isEye ? '5' : '3'} step="0.02" value={zoom} onChange={(event) => setZoom(+event.target.value)} className="w-full accent-[#e8a4ae]" />
          </label>
          <label className="grid grid-cols-[auto_1fr] items-center gap-3 text-sm">
            <span>Left / right</span>
            <input type="range" min="-100" max="100" value={pan.x} onChange={(event) => setPan({ ...pan, x: +event.target.value })} className="w-full accent-[#e8a4ae]" />
          </label>
          <label className="grid grid-cols-[auto_1fr] items-center gap-3 text-sm">
            <span>Up / down</span>
            <input type="range" min="-100" max="100" value={pan.y} onChange={(event) => setPan({ ...pan, y: +event.target.value })} className="w-full accent-[#e8a4ae]" />
          </label>
          <label className="flex min-h-8 items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={contrast} onChange={(event) => setContrast(event.target.checked)} className="size-4 accent-[#e8a4ae]" />
            Boost contrast for sharper dots & lashes
          </label>
        </fieldset>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
      <footer className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#eed8bb]/15 pt-3">
        <button type="button" onClick={onCancel} className={`${control} hover:bg-white/10`}>Cancel</button>
        <button type="button" onClick={() => void apply()} disabled={!image || saving} className={`${control} inline-flex items-center gap-2 bg-[#eed8bb] font-semibold text-[#24151b] hover:bg-[#f7e6d0] disabled:opacity-45`}>
          <Crop className="size-4" />{saving ? 'Saving crop…' : isEye ? 'Use eye crop' : 'Use cropped photo'}
        </button>
      </footer>
    </dialog>
  );
}
