'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CalendarDays, Flower2, LockKeyhole, Mail } from 'lucide-react';
import styles from './RecipientStationery.module.css';

function useClock(date?: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!date) return;
    const refresh = () => setNow(Date.now());
    const id = window.setInterval(refresh, 1000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, [date]);
  return now;
}

const calmQuery = '(prefers-reduced-motion: reduce)';

function subscribeToMotion(refresh: () => void) {
  const query = window.matchMedia(calmQuery);
  query.addEventListener('change', refresh);
  return () => query.removeEventListener('change', refresh);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeToMotion, () => window.matchMedia(calmQuery).matches, () => true);
}

export function RecipientDate({ date }: { date: string }) {
  const value = new Date(date);
  if (!Number.isFinite(value.getTime())) return null;
  return (
    <time className={styles.date} dateTime={date}>
      {new Intl.DateTimeFormat(undefined, {
        year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
      }).format(value)}
    </time>
  );
}

export function RecipientCountdown({ date }: { date: string }) {
  const now = useClock(date);
  const ms = Date.parse(date) - now;
  const total = Math.max(0, Math.ceil(ms / 60000));
  if (!Number.isFinite(total) || total === 0) return null;
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  return <p className={styles.countdown}>{[days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`].filter(Boolean).join(' ')} left</p>;
}

export function RecipientLayout({ label, preview = false, children }: { label?: string; preview?: boolean; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.frame}>
        <header className={styles.masthead}>
          <span className={styles.wordmark}>Bloom</span>
          {preview ? <span>Preview only · Nothing is sent</span> : label && <span>{label}</span>}
        </header>
        {children}
        <footer className={styles.footer}>
          <span>Made with Bloom by The Flow Labs</span>
          {preview ? (
            <a href="/bloom" onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !document.referrer) return;
              const previous = new URL(document.referrer);
              if (previous.origin !== window.location.origin || previous.pathname !== '/bloom') return;
              event.preventDefault();
              window.history.back();
            }}>Back to Bloom Studio</a>
          ) : <a href="/bloom">Make a bloom</a>}
        </footer>
      </div>
    </div>
  );
}

export function RecipientState({
  title, text, mark = 'sealed', children, busy = false,
}: { title: string; text?: string; mark?: 'sealed' | 'date' | 'lock' | 'garden'; children?: ReactNode; busy?: boolean }) {
  const Mark = mark === 'date' ? CalendarDays : mark === 'lock' ? LockKeyhole : mark === 'garden' ? Flower2 : Mail;
  return (
    <section className={styles.spread} aria-busy={busy || undefined}>
      <div className={styles.artShell} aria-hidden="true">
        <div className={styles.seal}><Mark strokeWidth={.85} /></div>
      </div>
      <div className={styles.sheet}>
        <h1 className={styles.heading} tabIndex={-1}>{title}</h1>
        {text && <p className={styles.copy}>{text}</p>}
        {children && <div className={styles.section}>{children}</div>}
      </div>
    </section>
  );
}

export function resolveBloomSlug(pathname: string, segment: 's' | 'g', query: string | null) {
  const pathSlug = pathname.match(new RegExp(`^/${segment}/([^/]+)/?$`))?.[1];
  const candidate = pathSlug || query?.trim();
  return candidate && /^[a-zA-Z0-9_-]{1,32}$/.test(candidate) ? candidate : null;
}

export function bloomAction(action: string, params?: Record<string, string>) {
  return `/api/bloom?${new URLSearchParams({ action, ...params })}`;
}

export function postBloom(action: string, data: Record<string, unknown>, signal?: AbortSignal) {
  return fetch(bloomAction(action), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(data),
    signal,
  });
}

export function useAtBoundary(date: string | null | undefined, refresh: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled || !date) return;
    const boundary = Date.parse(date);
    if (!Number.isFinite(boundary)) return;
    let timeout: number;
    const check = () => {
      if (Date.now() >= boundary) refresh();
    };
    const schedule = () => {
      const delay = Math.min(Math.max(250, boundary - Date.now() + 200), 2_147_000_000);
      timeout = window.setTimeout(() => {
        if (Date.now() < boundary) schedule();
        else check();
      }, delay);
    };
    schedule();
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', check);
    };
  }, [date, refresh, enabled]);
}
