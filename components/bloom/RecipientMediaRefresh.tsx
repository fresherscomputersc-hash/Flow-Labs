'use client';

import { useState } from 'react';
import type { BloomShareRecord } from '@/lib/bloom-data';
import styles from './RecipientStationery.module.css';

export function RecipientMediaRefresh({ record, reload }: { record: BloomShareRecord; reload: () => Promise<void> }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'updated' | 'error'>('idle');
  if (!record.voice_note_url && !record.photo_url && !record.photo_url_2 && !record.audio_url) return null;

  async function refresh() {
    setStatus('loading');
    try {
      await reload();
      setStatus('updated');
    } catch {
      setStatus('error');
    }
  }

  return (
    <details>
      <summary className={styles.summary}>Trouble loading a photo or audio?</summary>
      <button type="button" className={styles.secondary} onClick={() => void refresh()} disabled={status === 'loading'}>
        {status === 'loading' ? 'Refreshing…' : 'Reload photos and audio'}
      </button>
      {status === 'updated' && <p className={styles.copy} role="status">Media links refreshed.</p>}
      {status === 'error' && <p className={styles.error} role="alert">Couldn’t reload the media. Please try again.</p>}
    </details>
  );
}
