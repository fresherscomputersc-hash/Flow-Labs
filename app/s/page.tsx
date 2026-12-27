'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Flame, MailOpen } from 'lucide-react';
import RecipientArtwork from '@/components/bloom/RecipientArtwork';
import { RecipientLetter } from '@/components/bloom/RecipientLetter';
import { RecipientReaction } from '@/components/bloom/RecipientReaction';
import {
  bloomAction, postBloom, RecipientCountdown, RecipientDate, RecipientLayout, RecipientState,
  resolveBloomSlug, useAtBoundary, useReducedMotion,
} from '@/components/bloom/RecipientStationery';
import styles from '@/components/bloom/RecipientStationery.module.css';
import type { BloomShareRecord } from '@/lib/bloom-data';

type Gate = {
  state: 'ready' | 'locked' | 'scheduled' | 'expired' | 'unavailable' | 'burned' | 'not_found' | 'loading' | 'error';
  reveal_at?: string | null;
  expires_at?: string | null;
  pin_hint?: string | null;
};
type Preview = { record: BloomShareRecord; previewPin?: string };
type OpenedBloom = { record: BloomShareRecord; access_token: string };

function previewGate(draft: Preview): Gate {
  const { record, previewPin } = draft;
  const now = Date.now();
  if (record.burned_at) return { state: 'burned' };
  if (record.expires_at && Date.parse(record.expires_at) <= now) return { state: 'expired' };
  if (record.reveal_at && Date.parse(record.reveal_at) > now) return { state: 'scheduled', reveal_at: record.reveal_at, expires_at: record.expires_at };
  return { state: previewPin ? 'locked' : 'ready', pin_hint: record.pin_hint, expires_at: record.expires_at };
}

function loadPreview(): Preview | null {
  try {
    const raw = sessionStorage.getItem('bloom:preview');
    if (!raw) return null;
    const draft = JSON.parse(raw) as Preview;
    return draft.record?.flower_type && draft.record.message_type && draft.record.animation_style ? draft : null;
  } catch {
    return null;
  }
}

function RecipientBloom({ opened, preview, finish, onClosed, onInvalid, onRefresh }: {
  opened: OpenedBloom;
  preview: boolean;
  finish: () => Promise<void>;
  onClosed: () => void;
  onInvalid: () => void;
  onRefresh: () => Promise<void>;
}) {
  const { record, access_token } = opened;
  const reduced = useReducedMotion();
  const [still, setStill] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [finishState, setFinishState] = useState<'idle' | 'saving' | 'finished' | 'error'>('idle');
  const titleRef = useRef<HTMLHeadingElement>(null);
  const finishPending = useRef(false);
  const autoFinishTried = useRef(false);
  const calm = reduced || still;

  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, []);
  useAtBoundary(record.expires_at, onInvalid);

  const updateProgress = useCallback((value: number) => {
    setProgress(value);
    if (value >= 1) setPlaying(false);
  }, []);

  const finishReading = useCallback(async () => {
    if (finishPending.current || finishState === 'finished') return;
    finishPending.current = true;
    setFinishState('saving');
    try {
      await finish();
      setFinishState('finished');
      if (record.burn_after_read) onClosed();
    } catch {
      setFinishState('error');
    } finally {
      finishPending.current = false;
    }
  }, [finish, finishState, onClosed, record.burn_after_read]);

  useEffect(() => {
    if (progress >= 1 && !calm && !record.burn_after_read && !autoFinishTried.current) {
      autoFinishTried.current = true;
      void finishReading();
    }
  }, [calm, finishReading, progress, record.burn_after_read]);

  async function sendReaction(emoji: string, replyNote: string | null) {
    if (preview) return;
    const response = await postBloom('react', { slug: record.slug, access_token, emoji, replyNote });
    if (!response.ok) throw new Error('Reaction not sent');
  }

  return (
    <div className={styles.spread}>
      <RecipientArtwork
        record={record}
        preview={preview}
        opened
        still={calm}
        playing={playing}
        progress={progress}
        onProgress={updateProgress}
        onPlayback={() => {
          if (progress >= 1) setProgress(0);
          setPlaying(!playing);
        }}
        onStill={() => { setStill(true); setPlaying(false); }}
      />
      <div className={styles.sheet}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.heading} dir="auto">{record.recipient_name ? `For ${record.recipient_name}` : 'A bloom for you'}</h1>
        {record.burn_after_read && <p className={styles.notice}><Flame size={16} aria-hidden="true" /> This bloom can only be opened once. Keep this tab open until you’re done.</p>}
        <RecipientLetter record={record} preview={preview} reloadMedia={onRefresh} />
        <RecipientReaction onSend={sendReaction} preview={preview} />
        <section className={`${styles.section} ${styles.form}`}>
          {finishState === 'finished' ? <p role="status" className={styles.copy}>{preview ? 'Preview complete. No one was notified.' : 'Bloom finished. You can stay and read it again.'}</p> : (
            <>
              {record.burn_after_read && <p className={styles.copy}>When you’re done, close the bloom. You won’t be able to open it again.</p>}
              <button type="button" className={styles.button} disabled={finishState === 'saving'} onClick={() => void finishReading()}>
                {finishState === 'saving' ? 'Finishing…' : record.burn_after_read ? 'Finish and close bloom' : 'Finish reading'}
              </button>
              {finishState === 'error' && <p className={styles.error} role="alert">Couldn’t finish the bloom. Your note is still here; please try again.</p>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function RecipientExperience({ querySlug, preview }: { querySlug: string | null; preview: boolean }) {
  const [gate, setGate] = useState<Gate>({ state: 'loading' });
  const [slug, setSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState<Preview | null>(null);
  const [opened, setOpened] = useState<OpenedBloom | null>(null);
  const [pin, setPin] = useState('');
  const [opening, setOpening] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const gateRequest = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLInputElement>(null);
  const openRequest = useRef<AbortController | null>(null);
  const mediaRequest = useRef<AbortController | null>(null);
  const routeEpoch = useRef(0);

  const clearRequests = useCallback(() => {
    routeEpoch.current += 1;
    gateRequest.current?.abort();
    openRequest.current?.abort();
    mediaRequest.current?.abort();
    openRequest.current = null;
  }, []);

  const check = useCallback(async (urlSlug: string) => {
    gateRequest.current?.abort();
    const controller = new AbortController();
    gateRequest.current = controller;
    setChecking(true);
    try {
      const response = await fetch(bloomAction('read', { slug: urlSlug }), { cache: 'no-store', signal: controller.signal });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (['ready', 'locked', 'scheduled', 'expired', 'unavailable', 'burned'].includes(result.state)) {
        setGate(result as Gate);
      } else if (response.status === 404) {
        setGate({ state: 'not_found' });
      } else {
        setGate({ state: 'error' });
      }
    } catch {
      if (!controller.signal.aborted) setGate({ state: 'error' });
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }, []);

  useEffect(() => {
    setOpened(null);
    setOpening(false);
    setGate({ state: 'loading' });
    setError('');
    setPin('');
    if (preview) {
      setChecking(false);
      const local = loadPreview();
      setDraft(local);
      setSlug(null);
      setGate(local ? previewGate(local) : { state: 'not_found' });
      return clearRequests;
    }
    setDraft(null);
    const resolved = resolveBloomSlug(window.location.pathname, 's', querySlug);
    setSlug(resolved);
    if (resolved) void check(resolved);
    else setGate({ state: 'not_found' });
    return clearRequests;
  }, [check, clearRequests, preview, querySlug]);

  useEffect(() => {
    if (error && !opening && gate.state === 'locked') formRef.current?.focus();
  }, [error, gate.state, opening]);

  const checkAgain = useCallback(() => {
    if (openRequest.current) return;
    if (preview && draft) setGate(previewGate(draft));
    else if (slug && !preview) void check(slug);
  }, [check, draft, preview, slug]);

  useAtBoundary(gate.state === 'scheduled' ? gate.reveal_at : null, checkAgain, !opened);
  useAtBoundary(gate.state === 'ready' || gate.state === 'locked' ? gate.expires_at : null, checkAgain, !opened);

  async function handleOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (openRequest.current) return;
    const controller = new AbortController();
    openRequest.current = controller;
    gateRequest.current?.abort();
    setChecking(false);
    setError('');
    setOpening(true);
    try {
      if (preview && draft) {
        const current = previewGate(draft);
        if (current.state !== 'ready' && current.state !== 'locked') {
          setGate(current);
        } else if (draft.previewPin && pin.trim() !== draft.previewPin) {
          setError('That PIN doesn’t match. Check the hint or ask the sender.');
        } else {
          setOpened({ record: draft.record, access_token: '' });
        }
        return;
      }
      if (!slug) return;
      const response = await postBloom('open', { slug, ...(pin.trim() ? { pin: pin.trim() } : {}) }, controller.signal);
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok && result.record?.slug === slug && result.access_token) {
        setOpened(result as OpenedBloom);
      } else if (['expired', 'unavailable', 'burned'].includes(result.code)) {
        setGate({ state: result.code });
      } else if (result.code === 'scheduled' || result.code === 'locked') {
        await check(slug);
      } else if (result.code === 'incorrect_pin' || (result.code === 'invalid_request' && gate.state === 'locked')) {
        setError('That PIN doesn’t match. Check the hint or ask the sender.');
      } else if (response.status === 429) {
        setError('Too many attempts. Wait a little before trying again.');
      } else if (response.status === 404) {
        setGate({ state: 'not_found' });
      } else {
        setError('Couldn’t open the bloom. Check your connection and try again.');
      }
    } catch {
      if (!controller.signal.aborted) setError('Couldn’t open the bloom. Check your connection and try again.');
    } finally {
      if (openRequest.current === controller) {
        setOpening(false);
        openRequest.current = null;
      }
    }
  }

  const finish = useCallback(async () => {
    if (!opened || preview) return;
    const epoch = routeEpoch.current;
    const response = await postBloom('finish', { slug: opened.record.slug, access_token: opened.access_token });
    if (!response.ok || epoch !== routeEpoch.current) throw new Error('Bloom could not be finished');
  }, [opened, preview]);

  const refresh = useCallback(async () => {
    if (!opened || preview) return;
    mediaRequest.current?.abort();
    const controller = new AbortController();
    mediaRequest.current = controller;
    const response = await postBloom('open', { slug: opened.record.slug, access_token: opened.access_token }, controller.signal);
    if (!response.ok) throw new Error('Bloom could not be refreshed');
    const result = await response.json() as OpenedBloom;
    if (controller.signal.aborted || result.record?.slug !== opened.record.slug) throw new Error('Bloom media unavailable');
    setOpened((current) => current?.access_token === opened.access_token ? { record: result.record, access_token: result.access_token || opened.access_token } : current);
  }, [opened, preview]);

  const close = useCallback(() => {
    clearRequests();
    setOpened(null);
    setGate({ state: 'burned' });
  }, [clearRequests]);
  const expire = useCallback(() => {
    clearRequests();
    setOpened(null);
    setGate({ state: 'expired' });
  }, [clearRequests]);

  let content;
  if (opened) {
    content = <RecipientBloom opened={opened} preview={preview} finish={finish} onClosed={close} onInvalid={expire} onRefresh={refresh} />;
  } else if (gate.state === 'loading') {
    content = <RecipientState title="Finding your bloom" busy />;
  } else if (gate.state === 'not_found') {
    content = <RecipientState title={preview ? 'No preview in this tab' : 'We couldn’t find this bloom'} text={preview ? 'Return to the creator and open the preview again.' : 'Check the link or ask the sender to share it again.'}>{preview && <a href="/bloom" className={styles.secondary}>Back to the creator</a>}</RecipientState>;
  } else if (gate.state === 'error') {
    content = <RecipientState title="Couldn’t load this bloom" text="Check your connection and try again."><button type="button" className={styles.button} onClick={checkAgain} disabled={checking}>{checking ? 'Checking…' : 'Try again'}</button></RecipientState>;
  } else if (gate.state === 'burned' || gate.state === 'unavailable') {
    content = <RecipientState title={gate.state === 'burned' ? 'This bloom is closed' : 'This bloom is no longer available'} text={gate.state === 'burned' ? preview ? 'Your real bloom hasn’t been opened or closed.' : 'It was made to be opened once.' : 'It may have been opened once already or taken down by the sender.'} />;
  } else if (gate.state === 'expired') {
    content = <RecipientState title="This bloom has expired" text="Its viewing window has ended. Ask the sender if they can share a new bloom." />;
  } else if (gate.state === 'scheduled') {
    content = <RecipientState title="It isn’t time to open yet" mark="date" text="Your bloom will be ready at this time, in your time zone.">
      {gate.reveal_at && <><RecipientDate date={gate.reveal_at} /><RecipientCountdown date={gate.reveal_at} /></>}
      <div className={styles.row} style={{ marginTop: '.8rem' }}>
        <button type="button" className={styles.secondary} onClick={checkAgain} disabled={checking}>{checking ? 'Checking…' : 'Check again'}</button>
        {preview && draft && <button type="button" className={styles.button} onClick={() => setOpened({ record: draft.record, access_token: '' })}>Preview the opened bloom</button>}
      </div>
    </RecipientState>;
  } else {
    const locked = gate.state === 'locked';
    content = <RecipientState title={locked ? 'This bloom needs a PIN' : 'A bloom for you'} mark={locked ? 'lock' : 'sealed'} text={locked ? 'Enter the PIN shared by the sender.' : 'Open the envelope to see your flower and read the note.'}>
      <form className={styles.form} onSubmit={(event) => void handleOpen(event)}>
        {(!preview || draft?.record.burn_after_read) && <p className={styles.notice}><Flame size={16} aria-hidden="true" /> {preview ? 'Your bloom can be opened only once.' : 'Some blooms can be opened only once. Open this one when you’re ready to read.'}</p>}
        {locked && (
          <>
            <label className={styles.field}>
              PIN
              <input
                className={styles.input} type="password" autoComplete="off" maxLength={12}
                required disabled={opening} value={pin} ref={formRef}
                aria-describedby={[gate.pin_hint && 'recipient-pin-hint', error && 'recipient-open-error'].filter(Boolean).join(' ') || undefined}
                aria-invalid={Boolean(error) || undefined}
                onChange={(event) => { setPin(event.target.value); setError(''); }}
              />
            </label>
            {gate.pin_hint && <p id="recipient-pin-hint" className={styles.copy} dir="auto">Hint: {gate.pin_hint}</p>}
          </>
        )}
        <button type="submit" className={styles.button} disabled={opening}>
          <MailOpen size={18} aria-hidden="true" /> {opening ? 'Opening…' : 'Open bloom'}
        </button>
        {error && <p id="recipient-open-error" role="alert" className={styles.error}>{error}</p>}
      </form>
    </RecipientState>;
  }
  return <RecipientLayout preview={preview}>{content}</RecipientLayout>;
}

function RecipientRoute() {
  const search = useSearchParams();
  const querySlug = search.get('slug');
  const preview = search.get('preview') === '1';
  return <RecipientExperience key={preview ? 'preview' : `share:${querySlug ?? ''}`} querySlug={querySlug} preview={preview} />;
}

export default function RecipientSharePage() {
  return <Suspense fallback={<RecipientLayout><RecipientState title="Finding your bloom" busy /></RecipientLayout>}><RecipientRoute /></Suspense>;
}
