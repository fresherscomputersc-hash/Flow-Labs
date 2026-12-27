export const BLOOM_PREVIEW_KEY = 'bloom:preview';
export const MAX_REVEAL_DAYS = 365;
const DAY_MS = 86_400_000;

export function giftDates(value: string, hours: number, now = Date.now()) {
  const reveal = value ? Date.parse(value) : null;
  if (reveal !== null && (!Number.isFinite(reveal) || reveal <= now)) {
    throw new Error('Choose a reveal time in the future.');
  }
  if (reveal !== null && reveal > now + MAX_REVEAL_DAYS * DAY_MS) {
    throw new Error('Choose a reveal time within the next year.');
  }
  return { revealAt: reveal === null ? null : new Date(reveal).toISOString(), expiresAt: new Date((reveal ?? now) + hours * 3_600_000).toISOString() };
}

export function mediaType(file: Blob, name = '') {
  const declared = file.type.toLowerCase().split(';')[0];
  const canonical: Record<string, string> = { 'audio/x-wav': 'audio/wav', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/mp3': 'audio/mpeg' };
  if (declared && declared !== 'application/octet-stream') return canonical[declared] ?? declared;
  if (/\.m4a$/i.test(name)) return 'audio/mp4';
  if (/\.wav$/i.test(name)) return 'audio/wav';
  if (/\.mp3$/i.test(name)) return 'audio/mpeg';
  return '';
}

export function whatsappShare(url: string, description: string) {
  return `https://wa.me/?text=${encodeURIComponent(`${description}\n${url}`)}`;
}

export function telegramShare(url: string, description: string) {
  return `https://t.me/share/url?${new URLSearchParams({ url, text: description })}`;
}
