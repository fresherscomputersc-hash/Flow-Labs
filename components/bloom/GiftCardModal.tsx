'use client';

import { useEffect, useId, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, QrCode, Share2, X } from 'lucide-react';
import { FLOWERS, type FlowerType } from '@/lib/bloom-data';

interface GiftCardModalProps {
  shareUrl: string;
  flowerType: FlowerType;
  recipientName?: string;
  senderName?: string;
  expiresAt?: string | null;
  onClose: () => void;
}

const paper = '#fbf7ef';
const ink = '#29201e';
const secondary = '#62554d';
const rule = '#d2bdae';
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8c4af] disabled:opacity-45';

function drawQr(ctx: CanvasRenderingContext2D, qr: ReturnType<typeof QRCode.create>, cx: number, cy: number, maxSize: number) {
  const quiet = 4;
  const cells = qr.modules.size + quiet * 2;
  const unit = Math.floor(maxSize / cells);
  if (unit < 1) throw new Error('The Bloom link is too long for this card.');
  const size = unit * cells;
  const x = Math.round(cx - size / 2);
  const y = Math.round(cy - size / 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#141414';
  for (let row = 0; row < qr.modules.size; row++) {
    for (let col = 0; col < qr.modules.size; col++) {
      if (qr.modules.get(row, col)) ctx.fillRect(x + (col + quiet) * unit, y + (row + quiet) * unit, unit, unit);
    }
  }
}

function drawSprig(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.save();
  ctx.translate(540, 568);
  ctx.strokeStyle = '#5e6a57';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-23, 162);
  ctx.bezierCurveTo(38, 112, -36, 28, 2, -17);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const [x, y, side, length] of [[0, 40, -1, 106], [6, 73, 1, 116], [7, 107, -1, 72]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + side * 17, y - 37, x + side * length * 0.7, y - 58, x + side * length, y - 48);
    ctx.bezierCurveTo(x + side * length * 0.8, y - 14, x + side * 24, y + 6, x, y);
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * 30, y - 27, x + side * length, y - 48);
    ctx.stroke();
  }
  ctx.translate(0, -48);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  for (let i = 0; i < 9; i++) {
    ctx.rotate(Math.PI * 2 / 9);
    ctx.beginPath();
    ctx.moveTo(-8, 3);
    ctx.bezierCurveTo(-57, -20, -54, -74, -9, -73);
    ctx.bezierCurveTo(36, -74, 25, -29, -8, 3);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8b5360';
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-38, 3, -14, -34, 10, -22);
  ctx.bezierCurveTo(36, -7, 8, 18, -1, 0);
  ctx.stroke();
  ctx.restore();
}

function toPng(canvas: HTMLCanvasElement, filename: string) {
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], filename, { type: 'image/png' }));
      else reject(new Error('Image export failed'));
    }, 'image/png');
  });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export default function GiftCardModal({ shareUrl, flowerType, recipientName, senderName, expiresAt, onClose }: GiftCardModalProps) {
  const title = useId();
  const description = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [files, setFiles] = useState<{ card: File; qr: File } | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    setCanShare(typeof navigator.share === 'function');
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let active = true;
    setFiles(null);
    setError('');
    setStatus('');

    const render = async () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) throw new Error('Canvas unavailable');
      const flower = FLOWERS[flowerType];
      const qr = QRCode.create(shareUrl, { errorCorrectionLevel: 'M' });
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, 1080, 1920);
      ctx.strokeStyle = rule;
      ctx.lineWidth = 2;
      ctx.strokeRect(69, 69, 942, 1782);
      ctx.strokeRect(81, 81, 918, 1758);

      ctx.textAlign = 'center';
      ctx.fillStyle = secondary;
      ctx.font = '32px Georgia, serif';
      ctx.fillText('Bloom correspondence', 540, 217);
      ctx.fillStyle = ink;
      ctx.font = 'italic 80px Georgia, serif';
      ctx.fillText(recipientName?.trim() ? `For ${recipientName.trim()}` : 'A bloom for you', 540, 376, 820);
      ctx.fillStyle = secondary;
      ctx.font = '35px Georgia, serif';
      ctx.fillText(senderName?.trim() ? `From ${senderName.trim()}` : 'A flower with something to say', 540, 443, 810);
      drawSprig(ctx, flower.accent);
      ctx.strokeStyle = rule;
      ctx.beginPath();
      ctx.moveTo(324, 789);
      ctx.lineTo(756, 789);
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = '54px Georgia, serif';
      ctx.fillText('Open your bloom', 540, 900);
      ctx.fillStyle = secondary;
      ctx.font = '30px system-ui, sans-serif';
      ctx.fillText('Point your camera at the code', 540, 959);
      drawQr(ctx, qr, 540, 1245, 470);
      const expiry = expiresAt ? new Date(expiresAt) : null;
      const expiryText = expiry && Number.isFinite(expiry.getTime())
        ? `Link available until ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(expiry)}` : '';
      if (expiryText) ctx.fillText(expiryText, 540, 1558, 820);
      ctx.font = '26px system-ui, sans-serif';
      ctx.fillText(shareUrl.replace(/^https?:\/\//, ''), 540, 1652, 810);
      ctx.font = 'italic 30px Georgia, serif';
      ctx.fillText('The Flow Labs', 540, 1760);

      const printable = document.createElement('canvas');
      printable.width = 1200;
      printable.height = 1400;
      const print = printable.getContext('2d');
      if (!print) throw new Error('Canvas unavailable');
      print.fillStyle = '#fff';
      print.fillRect(0, 0, printable.width, printable.height);
      drawQr(print, qr, 600, 650, 920);
      print.textAlign = 'center';
      print.fillStyle = '#141414';
      print.font = '55px Georgia, serif';
      print.fillText('Scan to open your Bloom', 600, 1170, 960);
      print.font = '32px system-ui, sans-serif';
      print.fillText(shareUrl.replace(/^https?:\/\//, ''), 600, 1240, 960);
      if (expiryText) print.fillText(expiryText, 600, 1300, 960);

      const [card, qrFile] = await Promise.all([toPng(canvas, `bloom-card-${flowerType}.png`), toPng(printable, 'bloom-printable-qr.png')]);
      if (active) setFiles({ card, qr: qrFile });
    };
    void render().catch(() => { if (active) setError('Could not prepare the PNGs. You can still copy the Bloom link.'); });
    return () => { active = false; };
  }, [expiresAt, flowerType, recipientName, senderName, shareUrl]);

  const copyLink = async () => {
    setStatus('');
    setError('');
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus('Bloom link copied.');
    } catch {
      setError('Could not copy automatically. Select the link below to copy it.');
    }
  };

  const share = async () => {
    setStatus('');
    setError('');
    try {
      const file = files?.card;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'A Bloom for you' });
      } else {
        await navigator.share({ url: shareUrl, title: 'A Bloom for you' });
      }
    } catch (failure) {
      if (!(failure instanceof Error && failure.name === 'AbortError')) setError('Sharing is unavailable here. Download the card or copy the link instead.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={title}
      aria-describedby={description}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(29rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-[#e8c4af]/25 bg-[#1b1317] p-4 text-[#f5e7de] shadow-2xl backdrop:bg-[#0a0609]/85 sm:p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 id={title} className="font-serif text-2xl">Bloom gift card</h2>
          <p id={description} className="mt-1 text-sm leading-snug text-[#dec7b8]">Save a story-sized card or print the code yourself.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close gift card" className={`${button} shrink-0 hover:bg-white/10`}><X className="size-4" /></button>
      </header>
      <figure className="my-3 flex justify-center rounded-xl border border-[#eed8bb]/15 bg-[#110c0f] p-2.5">
        <canvas ref={canvasRef} width={1080} height={1920} role="img" aria-label="Gift card with botanical illustration and a QR code to open the Bloom" className="block h-[min(44dvh,26rem)] w-auto max-w-full object-contain" />
      </figure>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!files} onClick={() => files && download(files.card)} className={`${button} bg-[#eed8bb] text-[#24151b] hover:bg-[#ffecd6]`}><Download className="size-4" /> Download card</button>
        <button type="button" disabled={!files} onClick={() => files && download(files.qr)} className={`${button} border border-[#e8c4af]/30 hover:bg-white/10`}><QrCode className="size-4" /> Printable QR</button>
        {canShare && <button type="button" onClick={() => void share()} className={`${button} border border-[#e8c4af]/30 hover:bg-white/10`}><Share2 className="size-4" /> Share…</button>}
        <button type="button" onClick={() => void copyLink()} className={`${button} border border-[#e8c4af]/30 hover:bg-white/10 ${canShare ? '' : 'col-span-2'}`}><Copy className="size-4" /> Copy Bloom link</button>
      </div>
      <p className="mt-2 text-xs text-[#dec7b8]">Card: 1080 × 1920 PNG. Printable QR: black ink on white.</p>
      {status && <p role="status" className="mt-2 text-xs text-[#eed8bb]">{status}</p>}
      {error && <div className="mt-2 space-y-1 text-xs"><p role="alert" className="text-rose-200">{error}</p><a href={shareUrl} className="break-all underline">{shareUrl}</a></div>}
    </dialog>
  );
}
