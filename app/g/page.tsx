'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { GardenBouquet, type GardenStem } from '@/components/bloom/GardenBouquet';
import { GardenHost } from '@/components/bloom/GardenHost';
import {
  bloomAction, postBloom, RecipientCountdown, RecipientDate, RecipientLayout, RecipientState, resolveBloomSlug, useAtBoundary,
} from '@/components/bloom/RecipientStationery';
import styles from '@/components/bloom/RecipientStationery.module.css';

type GardenResult = {
  state: 'ready' | 'scheduled' | 'expired' | 'unavailable' | 'not_found' | 'error' | 'loading';
  garden?: { slug: string; title?: string | null; recipient_name?: string | null; reveal_at?: string | null; expires_at?: string | null };
  blooms?: { slug: string }[];
};

function GardenExperience() {
  const querySlug = useSearchParams().get('slug');
  const [slug, setSlug] = useState<string | null>(null);
  const [result, setResult] = useState<GardenResult>({ state: 'loading' });
  const [invite, setInvite] = useState<string | null>(null);
  const [inviteStatus, setInviteStatus] = useState<'none' | 'accepted' | 'rejected' | 'error'>('none');
  const [stems, setStems] = useState<GardenStem[] | null>(null);
  const [opening, setOpening] = useState(false);
  const [checking, setChecking] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const currentRequest = useRef<AbortController | null>(null);
  const currentBouquet = useRef<AbortController | null>(null);

  const check = useCallback(async (gardenSlug: string) => {
    currentRequest.current?.abort();
    const controller = new AbortController();
    currentRequest.current = controller;
    setChecking(true);
    try {
      const response = await fetch(bloomAction('garden-view', { slug: gardenSlug }), { cache: 'no-store', signal: controller.signal });
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok && ['ready', 'scheduled', 'expired', 'unavailable'].includes(payload.state)) {
        setResult(payload as GardenResult);
      } else if (response.status === 404) {
        setResult({ state: 'not_found' });
      } else {
        setResult({ state: 'error' });
      }
      if (payload.state !== 'ready') {
        currentBouquet.current?.abort();
        setStems(null);
        setOpening(false);
      }
    } catch {
      if (!controller.signal.aborted) setResult({ state: 'error' });
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }, []);

  useEffect(() => {
    const resolved = resolveBloomSlug(window.location.pathname, 'g', querySlug);
    const token = new URLSearchParams(window.location.hash.slice(1)).get('invite_token');
    setInvite(token);
    setInviteStatus('none');
    setSlug(resolved);
    setStems(null);
    setIssue(null);
    setOpening(false);
    if (!resolved) {
      setResult({ state: 'not_found' });
      return;
    }
    setResult({ state: 'loading' });
    void check(resolved);
    return () => {
      currentRequest.current?.abort();
      currentBouquet.current?.abort();
    };
  }, [check, querySlug]);

  useEffect(() => {
    if (!slug || !invite || result.state !== 'scheduled') return;
    let active = true;
    void postBloom('garden-invite', { slug, invite_token: invite }).then(async (response) => {
      const data = await response.json();
      if (active) setInviteStatus(response.ok && data.garden?.accepting ? 'accepted' : 'rejected');
    }).catch(() => { if (active) setInviteStatus('error'); });
    return () => { active = false; };
  }, [invite, result.state, slug]);

  const checkAgain = useCallback(() => { if (slug) void check(slug); }, [check, slug]);
  useAtBoundary(result.state === 'scheduled' ? result.garden?.reveal_at : null, checkAgain);
  useAtBoundary(result.state === 'ready' ? result.garden?.expires_at : null, checkAgain);

  async function openBouquet() {
    if (!result.blooms?.length || opening || result.state !== 'ready') return;
    currentBouquet.current?.abort();
    const controller = new AbortController();
    currentBouquet.current = controller;
    setOpening(true);
    setIssue(null);
    let next = result;
    if (issue) {
      try {
        const response = await fetch(bloomAction('garden-view', { slug: result.garden?.slug ?? '' }), { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Could not check for stems');
        next = await response.json() as GardenResult;
        if (controller.signal.aborted) return;
        setResult(next);
        if (next.state !== 'ready') {
          setStems(null);
          setOpening(false);
          return;
        }
      } catch {
        if (!controller.signal.aborted) {
          setOpening(false);
          setIssue('Couldn’t refresh the stem list. Check your connection and try again.');
        }
        return;
      }
    }
    const bloomSlugs = (next.blooms ?? []).map((bloom) => bloom.slug);
    const opened = new Map((stems ?? []).filter((stem) => bloomSlugs.includes(stem.record.slug)).map((stem) => [stem.record.slug, stem]));
    const toOpen = bloomSlugs.filter((bloomSlug) => !opened.has(bloomSlug));
    let pending = 0;
    await Promise.all(Array.from({ length: Math.min(5, toOpen.length) }, async () => {
      while (!controller.signal.aborted && pending < toOpen.length) {
        const bloomSlug = toOpen[pending++];
        try {
          const response = await fetch(bloomAction('open'), {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
            signal: controller.signal, body: JSON.stringify({ slug: bloomSlug }),
          });
          if (!response.ok) continue;
          const data = await response.json() as GardenStem;
          if (data.record?.slug === bloomSlug && data.access_token) opened.set(bloomSlug, data);
        } catch {
          // Individual notes stay sealed when an open request fails.
        }
      }
    }));
    if (controller.signal.aborted) return;
    setOpening(false);
    const ready = bloomSlugs.map((bloomSlug) => opened.get(bloomSlug)).filter((stem): stem is GardenStem => Boolean(stem));
    setStems(ready);
    if (ready.length < bloomSlugs.length) {
      const missed = bloomSlugs.length - ready.length;
      setIssue(ready.length ? `${missed} ${missed === 1 ? 'stem couldn’t' : 'stems couldn’t'} be opened.` : 'Couldn’t open the bouquet. Check your connection and try again.');
    }
  }

  let content;
  if (result.state === 'loading') {
    content = <RecipientState title="Finding your bouquet" mark="garden" busy />;
  } else if (result.state === 'scheduled') {
    const revealAt = result.garden?.reveal_at;
    const inviteUrl = inviteStatus === 'accepted' && slug && invite ? `/bloom?${new URLSearchParams({ garden: slug })}#${new URLSearchParams({ invite_token: invite })}` : null;
    content = (
      <RecipientState title="Your bouquet is still growing" mark="date" text="All the stems open together at the time below, in your time zone.">
        {revealAt && <><RecipientDate date={revealAt} /><RecipientCountdown date={revealAt} /></>}
        <div className={styles.section}>
          {inviteUrl ? (
            <a href={inviteUrl} className={styles.button}><Plus size={17} aria-hidden="true" /> Add a stem</a>
          ) : (
            <>
              <p className={styles.copy}>{inviteStatus === 'rejected' ? 'This invitation is no longer active. Ask the host for a new one.' : inviteStatus === 'error' ? 'Couldn’t check the invitation. Refresh this page and try again.' : 'If you were invited to add a stem, use the separate invitation from the host.'}</p>
              <button type="button" className={styles.secondary} style={{ marginTop: '.75rem' }} disabled={checking} onClick={checkAgain}>{checking ? 'Checking…' : 'Check again'}</button>
            </>
          )}
        </div>
      </RecipientState>
    );
  } else if (result.state === 'ready') {
    content = <GardenBouquet title={result.garden?.title} recipient={result.garden?.recipient_name} count={result.blooms?.length ?? 0} stems={stems} opening={opening} issue={issue} onOpen={() => void openBouquet()} />;
  } else if (result.state === 'expired') {
    content = <RecipientState title="This bouquet has expired" mark="garden" text="Its viewing window has ended." />;
  } else if (result.state === 'unavailable') {
    content = <RecipientState title="This bouquet is no longer available" mark="garden" text="Ask the host for a new link." />;
  } else if (result.state === 'error') {
    content = <RecipientState title="Couldn’t load the bouquet" mark="garden" text="Check your connection and try again."><button type="button" className={styles.button} disabled={checking} onClick={checkAgain}>{checking ? 'Checking…' : 'Try again'}</button></RecipientState>;
  } else {
    content = <RecipientState title="We couldn’t find this bouquet" mark="garden" text="Check the link or ask the host to share it again." />;
  }
  return <RecipientLayout label="Group bouquet">{content}</RecipientLayout>;
}

function GardenRoute() {
  const params = useSearchParams();
  return params.get('host') === '1' ? <GardenHost querySlug={params.get('slug')} /> : <GardenExperience />;
}

export default function GardenPage() {
  return <Suspense fallback={<RecipientLayout label="Group bouquet"><RecipientState title="Loading the garden" mark="garden" busy /></RecipientLayout>}><GardenRoute /></Suspense>;
}
