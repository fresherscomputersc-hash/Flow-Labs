'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, Copy, Link2 } from 'lucide-react';
import { FLOWERS, type ExpiryOption, type FlowerType } from '@/lib/bloom-data';
import { bloomAction, RecipientDate, RecipientLayout, useAtBoundary } from './RecipientStationery';
import styles from './RecipientStationery.module.css';
import hostStyles from './GardenHost.module.css';

type Garden = {
  slug: string;
  title: string | null;
  recipient_name: string | null;
  reveal_at: string;
  expires_at: string;
  revoked_at?: string | null;
  closed_at?: string | null;
};
type Contribution = { slug: string; flower_type: FlowerType; created_at: string; opened_at?: string | null; revoked_at?: string | null };
type Credentials = { slug: string; hostToken?: string };
type ManageOperation = 'status' | 'close' | 'revoke' | 'rotate_invite' | 'remove';

const expiryOptions: { value: ExpiryOption; title: string }[] = [
  { value: '24h', title: '1 day after opening' },
  { value: '48h', title: '2 days after opening' },
  { value: '7d', title: '7 days after opening' },
  { value: '30d', title: '30 days after opening' },
];

function makeSlug() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function dateValue(local: string) {
  const date = new Date(local);
  if (!Number.isFinite(+date)) return null;
  const pad = (value: number) => String(value).padStart(2, '0');
  const normalized = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return normalized === local ? date : null;
}

function apiError(code: string | undefined, status: number) {
  if (status === 429) return 'Too many requests. Wait a minute and try again.';
  if (status === 401) return 'Your sender sign-in expired. Sign in again from the sender inbox.';
  if (code === 'not_found') return 'This private host link couldn’t be verified. Use the link saved when you made the bouquet.';
  if (code === 'invite_unavailable') return 'This bouquet is no longer accepting new stems.';
  if (status === 400) return 'Check the opening date and the viewing window, then try again.';
  return 'Couldn’t save the change. Check your connection and try again.';
}

async function send<T>(action: string, payload?: Record<string, unknown>, bearer?: string): Promise<T> {
  const response = await fetch(bloomAction(action), {
    method: payload ? 'POST' : 'GET', cache: 'no-store',
    headers: { ...(payload ? { 'Content-Type': 'application/json' } : {}), ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(apiError(data.code, response.status));
  return data as T;
}

function LinkField({ title, link, note }: { title: string; link: string; note?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus(`${title} copied.`);
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus('Link selected. Copy it with your keyboard or Copy menu.');
    }
  }
  useEffect(() => setStatus(''), [link]);
  return (
    <div className={hostStyles.linkField}>
      <label className={styles.field}>{title}<input ref={input} className={styles.input} value={link} readOnly spellCheck={false} /></label>
      <button type="button" className={styles.secondary} onClick={() => void copy()}><Copy size={17} aria-hidden="true" /> Copy {title.toLowerCase()}</button>
      {note && <p className={styles.copy}>{note}</p>}
      {status && <p className={styles.copy} role="status">{status}</p>}
    </div>
  );
}

export function GardenHost({ querySlug }: { querySlug: string | null }) {
  const [title, setTitle] = useState('');
  const [recipient, setRecipient] = useState('');
  const [reveal, setReveal] = useState('');
  const [expiry, setExpiry] = useState<ExpiryOption>('30d');
  const [origin, setOrigin] = useState('');
  const [zone, setZone] = useState('your device’s time zone');
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [garden, setGarden] = useState<Garden | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [gardens, setGardens] = useState<Garden[]>([]);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [request, setRequest] = useState<'idle' | ManageOperation | 'create'>('idle');
  const [error, setError] = useState('');
  const [statusText, setStatusText] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [bearer, setBearer] = useState<string | undefined>();
  const heading = useRef<HTMLHeadingElement>(null);

  const refreshTime = useCallback(() => setNow(Date.now()), []);
  useAtBoundary(garden?.reveal_at, refreshTime);
  useAtBoundary(garden?.expires_at, refreshTime);

  const manageStatus = useCallback(async (auth: Credentials, token?: string) => {
    return send<{ garden: Garden; blooms: Contribution[] }>('garden-manage', {
      slug: auth.slug, operation: 'status', ...(auth.hostToken && { host_token: auth.hostToken }),
    }, auth.hostToken ? undefined : token);
  }, []);

  const loadGarden = useCallback(async (auth: Credentials, token?: string) => {
    setRequest('status');
    setError('');
    setCredentials(auth);
    setInviteToken(null);
    setGarden(null);
    setContributions([]);
    try {
      const data = await manageStatus(auth, token);
      setGarden(data.garden);
      setContributions(data.blooms ?? []);
      setNow(Date.now());
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Couldn’t open this host page.');
    } finally {
      setRequest('idle');
    }
  }, [manageStatus]);

  useEffect(() => {
    setOrigin(window.location.origin);
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' '));
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const privateToken = fragment.get('host_token');
    const slug = fragment.get('garden') ?? querySlug;
    if ((slug || privateToken) && (!slug || !/^[a-zA-Z0-9_-]{1,32}$/.test(slug))) {
      setError('Use the complete private host link to manage a bouquet.');
      return;
    }
    if (slug && privateToken) {
      void loadGarden({ slug, hostToken: privateToken });
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import('@/lib/supabase').then(async ({ supabase }) => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      const token = data.session?.access_token;
      setBearer(token);
      const auth = supabase.auth.onAuthStateChange((_, session) => { if (active) setBearer(session?.access_token); });
      unsubscribe = () => auth.data.subscription.unsubscribe();
      if (slug && token) void loadGarden({ slug }, token);
      else if (slug) setError('Sign in to the sender inbox, or use the private host link for this bouquet.');
    }).catch(() => {
      if (slug && active) setError('Couldn’t check the sender inbox. Use your private host link instead.');
    });
    return () => { active = false; unsubscribe?.(); };
  }, [loadGarden, querySlug]);

  useEffect(() => {
    if (!bearer) { setGardens([]); return; }
    let active = true;
    void send<{ gardens: Garden[] }>('sender-list', undefined, bearer)
      .then((data) => { if (active) setGardens(data.gardens ?? []); })
      .catch(() => { if (active) setGardens([]); });
    return () => { active = false; };
  }, [bearer]);

  useEffect(() => { if (garden) heading.current?.focus({ preventScroll: true }); }, [garden?.slug]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request !== 'idle') return;
    const date = dateValue(reveal);
    const current = Date.now();
    if (!date || +date <= current || +date > current + 365 * 24 * 60 * 60 * 1000) {
      setError('Choose a valid opening time within the next year.');
      return;
    }
    setRequest('create');
    setError('');
    setStatusText('');
    try {
      const data = await send<{ garden: Garden; invite_token: string; host_token: string }>('garden-create', {
        slug: makeSlug(), title: title.trim() || null, recipient_name: recipient.trim() || null, reveal_at: date.toISOString(), expiry_option: expiry,
      }, bearer);
      setGarden(data.garden);
      setNow(Date.now());
      setCredentials({ slug: data.garden.slug, hostToken: data.host_token });
      setInviteToken(data.invite_token);
      setContributions([]);
      setStatusText('Your bouquet is ready for contributions.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Couldn’t create your bouquet.');
    } finally {
      setRequest('idle');
    }
  }

  async function manage(operation: ManageOperation, contribution?: string) {
    if (!credentials || request !== 'idle') return;
    const confirmText = {
      status: '',
      close: 'Close contributions? The existing stems will still open on the chosen date.',
      revoke: 'Revoke the bouquet? Recipients and contributors will no longer be able to use it.',
      rotate_invite: 'Create a new invitation? The old contribution link will stop working.',
      remove: 'Remove this stem? It will no longer appear in the bouquet.',
    }[operation];
    if (confirmText && !window.confirm(confirmText)) return;
    setRequest(operation);
    setError('');
    setStatusText('');
    try {
      const result = await send<{ garden: Garden; blooms?: Contribution[]; invite_token?: string }>('garden-manage', {
        slug: credentials.slug, operation,
        ...(credentials.hostToken && { host_token: credentials.hostToken }),
        ...(contribution && { contribution_slug: contribution }),
      }, credentials.hostToken ? undefined : bearer);
      setGarden(result.garden);
      if (result.blooms) setContributions(result.blooms);
      else if (operation === 'remove') setContributions((items) => items.filter((item) => item.slug !== contribution));
      if (result.invite_token) setInviteToken(result.invite_token);
      else if (operation === 'close' || operation === 'revoke') setInviteToken(null);
      setStatusText({ status: 'Stem list updated.', close: 'Contributions are closed.', revoke: 'The bouquet was revoked.', rotate_invite: 'Your new invitation is ready.', remove: 'The stem was removed.' }[operation]);
      setNow(Date.now());
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Couldn’t save the change.');
    } finally {
      setRequest('idle');
    }
  }

  const disabled = request !== 'idle';
  const accepting = garden && !garden.closed_at && !garden.revoked_at && Date.parse(garden.reveal_at) > now && Date.parse(garden.expires_at) > now;
  const invitePath = garden && inviteToken ? `/bloom?${new URLSearchParams({ garden: garden.slug })}#${new URLSearchParams({ invite_token: inviteToken })}` : null;
  const hostPath = credentials?.hostToken ? `/g?host=1#${new URLSearchParams({ host_token: credentials.hostToken, garden: credentials.slug })}` : null;

  return (
    <RecipientLayout label="Bouquet host">
      <section className={styles.spread}>
        <div className={`${styles.artShell} ${hostStyles.hostArt}`} aria-hidden="true">
          <div className={styles.seal}><CalendarDays strokeWidth={.85} /></div>
        </div>
        <div className={styles.sheet}>
          <a href="/bloom" className={hostStyles.back}>Back to Bloom Studio</a>
          <h1 className={styles.heading} ref={heading} tabIndex={-1} dir="auto">{garden ? garden.title || 'Your bouquet' : 'Make a group bouquet'}</h1>
          {!garden ? (
            <>
              <p className={styles.copy}>Invite people to add a stem and a note. The recipient opens them together on the date you choose.</p>
              {!bearer && !credentials && <p className={styles.copy} style={{ marginTop: '.5rem' }}>No account needed. To save the bouquet to your sender inbox, <a className={hostStyles.textLink} href="/bloom?inbox=1">sign in before creating it</a>.</p>}
              {credentials ? <p className={styles.copy} role="status">{request === 'status' ? 'Opening the private host page…' : 'Couldn’t open the private host page.'}</p> : (
                <form className={`${styles.section} ${styles.form}`} onSubmit={(event) => void create(event)}>
                  <label className={styles.field}>Bouquet title (optional)<input maxLength={80} className={styles.input} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
                  <label className={styles.field}>Recipient name (optional)<input maxLength={40} className={styles.input} value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
                  <label className={styles.field}>Opening date and time<input type="datetime-local" className={styles.input} required value={reveal} aria-describedby="garden-host-zone" onChange={(event) => setReveal(event.target.value)} /></label>
                  <p className={styles.copy} id="garden-host-zone">Set in {zone}. Recipients see the equivalent time in their own time zone.</p>
                  <label className={styles.field}>Viewing window<select className={styles.input} value={expiry} onChange={(event) => setExpiry(event.target.value as ExpiryOption)}>{expiryOptions.map((option) => <option key={option.value} value={option.value}>{option.title}</option>)}</select></label>
                  <button type="submit" className={styles.button} disabled={disabled}>{request === 'create' ? 'Creating…' : 'Create bouquet'}</button>
                </form>
              )}
              {gardens.length > 0 && <div className={`${styles.section} ${styles.form}`}><h2 className={styles.subheading}>Your hosted bouquets</h2>{gardens.map((item) => <button type="button" className={styles.secondary} key={item.slug} disabled={disabled} onClick={() => void loadGarden({ slug: item.slug }, bearer)}>{item.title || 'Untitled bouquet'}</button>)}</div>}
            </>
          ) : (
            <>
              {garden.recipient_name && <p className={styles.from} dir="auto">For {garden.recipient_name}</p>}
              <div className={styles.section}>
                <p className={styles.copy}>{garden.revoked_at ? 'Revoked' : garden.closed_at ? 'Contributions closed' : accepting ? 'Accepting stems' : 'Contributions ended'}</p>
                <div className={hostStyles.times}>
                  <p className={styles.copy}>Opens <RecipientDate date={garden.reveal_at} /></p>
                  <p className={styles.copy}>Expires <RecipientDate date={garden.expires_at} /></p>
                </div>
              </div>
              <div className={`${styles.section} ${styles.form}`}>
                <h2 className={styles.subheading}>Bouquet links</h2>
                {!garden.revoked_at && <>
                  <LinkField title="Recipient link" link={`${origin}/g/${garden.slug}`} note="Send this link to the recipient when you’re ready. The notes stay sealed until the opening time." />
                  <a className={hostStyles.textLink} href={`/g?${new URLSearchParams({ slug: garden.slug })}`} target="_blank" rel="noreferrer">Open recipient page in a new tab</a>
                </>}
                {accepting && invitePath && <LinkField title="Invitation link" link={`${origin}${invitePath}`} note="Send this link only to people you want to add a stem." />}
                {hostPath && <LinkField title="Private host link" link={`${origin}${hostPath}`} note="Save this link for yourself. Anyone with it can manage this bouquet." />}
                {accepting && !invitePath && <p className={styles.copy}>If you lost your invitation link, create a new one below. The old link will stop working.</p>}
              </div>
            </>
          )}
          {credentials && !garden && request !== 'status' && <div className={styles.row} style={{ marginTop: '.75rem' }}><button className={styles.secondary} type="button" onClick={() => void loadGarden(credentials, bearer)}>Try again</button><a className={styles.secondary} href="/g?host=1">Make a new bouquet</a></div>}
          {error && <p role="alert" className={styles.error} style={{ marginTop: '.75rem' }}>{error}</p>}
          {statusText && <p role="status" className={styles.copy} style={{ marginTop: '.75rem' }}>{statusText}</p>}
        </div>
      </section>
      {garden && (
        <section className={`${styles.section} ${hostStyles.manage}`} aria-labelledby="garden-management">
          <h2 id="garden-management" className={styles.subheading}>Manage contributions</h2>
          <div className={styles.row}>
            <button type="button" className={styles.secondary} disabled={disabled} onClick={() => void manage('status')}>{request === 'status' ? 'Refreshing…' : 'Refresh stem list'}</button>
            {accepting && <><button type="button" className={styles.secondary} disabled={disabled} onClick={() => void manage('rotate_invite')}><Link2 size={17} aria-hidden="true" /> New invitation link</button><button type="button" className={styles.secondary} disabled={disabled} onClick={() => void manage('close')}>Close contributions</button></>}
            {!garden.revoked_at && <button type="button" className={styles.secondary} disabled={disabled} onClick={() => void manage('revoke')}>Revoke bouquet</button>}
          </div>
          {contributions.filter((item) => !item.revoked_at).length ? <ul className={hostStyles.stemList}>
            {contributions.filter((item) => !item.revoked_at).map((item, i) => <li key={item.slug}>
              <div><strong>Stem {i + 1}: {FLOWERS[item.flower_type]?.name || 'Flower'}</strong><RecipientDate date={item.created_at} /></div>
              {!garden.revoked_at && <button type="button" className={styles.secondary} disabled={disabled} onClick={() => void manage('remove', item.slug)} aria-label={`Remove stem ${i + 1}`}>Remove stem</button>}
            </li>)}
          </ul> : <p className={styles.copy} style={{ marginTop: '1rem' }}>No stems yet. Refresh the list to see new contributions.</p>}
        </section>
      )}
    </RecipientLayout>
  );
}
