'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, X } from 'lucide-react';
import { FLOWERS, type FlowerType } from '@/lib/bloom-data';

interface GiftCardModalProps {
  shareUrl: string;
  flowerType: FlowerType;
  recipientName?: string;
  senderName?: string;
  expiresAt?: string | null;
  onClose: () => void;
}

export default function GiftCardModal({
  shareUrl,
  flowerType,
  recipientName,
  senderName,
  expiresAt,
  onClose,
}: GiftCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const flower = FLOWERS[flowerType];
    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    // Dark luxury obsidian base
    ctx.fillStyle = '#060609';
    ctx.fillRect(0, 0, W, H);

    // Subtle radial ambient glow matching the flower
    const glow = ctx.createRadialGradient(W / 2, 620, 40, W / 2, 620, 560);
    glow.addColorStop(0, `${flower.accent}44`);
    glow.addColorStop(0.55, `${flower.palette[0]}18`);
    glow.addColorStop(1, 'rgba(6,6,9,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Delicate inner border frame
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    ctx.textAlign = 'center';

    // Top studio tag
    ctx.font = '500 26px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('THE FLOW LABS · 3D BLOOM', W / 2, 160);

    // Recipient title
    ctx.font = 'italic 400 84px "Playfair Display", Georgia, serif';
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fillText(recipientName ? `For ${recipientName}` : 'For Someone Special', W / 2, 540);

    if (senderName) {
      ctx.font = '400 32px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.fillText(`FROM ${senderName.toUpperCase()}`, W / 2, 625);
    }

    // Subtitle
    ctx.font = '400 30px "Inter", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText(`Scan to open your interactive ${flower.name.toLowerCase()}`, W / 2, 760);

    // QR Code
    void QRCode.toDataURL(shareUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#050507', light: '#ffffff' },
    }).then((dataUrl) => {
      const img = new Image();
      img.onload = () => {
        // Soft glass backing plate
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - 280, 860, 560, 560, 36);
        ctx.fill();

        ctx.drawImage(img, W / 2 - 250, 890, 500, 500);

        ctx.font = '500 26px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText(shareUrl.replace('https://', ''), W / 2, 1525);

        if (expiresAt) {
          ctx.font = '400 24px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.fillText(`Available until ${new Date(expiresAt).toLocaleDateString()}`, W / 2, 1595);
        }

        ctx.font = '500 24px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillText('THEFLOWLABS.ONLINE', W / 2, 1800);
        setReady(true);
      };
      img.src = dataUrl;
    });
  }, [shareUrl, flowerType, recipientName, senderName, expiresAt]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `bloom-gift-card-${flowerType}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="relative w-full max-w-sm rounded-2xl border border-white/15 bg-[#0c0c10] p-4 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Story & QR Gift Card</h2>
            <p className="text-[11px] text-white/50">1080×1920 ready for Instagram or print</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#060609] flex justify-center">
          <canvas ref={canvasRef} className="w-full max-h-[56vh] object-contain" />
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!ready}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-white text-[#050507] hover:bg-white/90 disabled:opacity-50 font-semibold text-xs py-2.5 transition"
        >
          <Download className="w-4 h-4" />
          Download PNG Card
        </button>
      </div>
    </div>
  );
}
