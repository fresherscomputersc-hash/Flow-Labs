import test from 'node:test';
import assert from 'node:assert/strict';
import { giftDates, mediaType, whatsappShare, telegramShare } from './studio-utils.ts';

const now = Date.parse('2026-01-01T12:00:00Z');

test('expiry starts at the scheduled reveal, not the day of creation', () => {
  assert.deepEqual(giftDates('2026-02-14T12:00:00Z', 720, now), {
    revealAt: '2026-02-14T12:00:00.000Z', expiresAt: '2026-03-16T12:00:00.000Z',
  });
  assert.equal(giftDates('', 24, now).expiresAt, '2026-01-02T12:00:00.000Z');
  for (const invalid of ['oops', '2025-12-31', '2028-01-01']) assert.throws(() => giftDates(invalid, 24, now));
});

test('share links preserve the message and the full URL', () => {
  const url = 'https://example.test/s/a?x=1&y=2';
  assert.equal(new URL(whatsappShare(url, 'For you & yours')).searchParams.get('text'), `For you & yours\n${url}`);
  assert.equal(new URL(telegramShare(url, 'For you')).searchParams.get('url'), url);
});

test('media MIME normalization handles Safari audio and codec suffixes', () => {
  assert.equal(mediaType(new Blob([], { type: 'audio/webm;codecs=opus' })), 'audio/webm');
  assert.equal(mediaType(new Blob([], { type: 'audio/x-m4a' })), 'audio/mp4');
  assert.equal(mediaType(new Blob([]), 'a.m4a'), 'audio/mp4');
});
