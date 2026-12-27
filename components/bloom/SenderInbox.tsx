'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowUpRight, Mail, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Reaction = { id: string; emoji: string; reply_note?: string | null; created_at: string };
type Item = { slug: string; recipient_name?: string | null; created_at: string; expires_at: string; reveal_at?: string | null; opened_at?: string | null; finished_at?: string | null; revoked_at?: string | null; burned_at?: string | null; reactions?: Reaction[] };
type Status = { share: Item; reactions?: Reaction[] };

async function send<T>(action: string, token?: string, payload?: unknown) {
  const response = await fetch(`/api/bloom?${new URLSearchParams({ action })}`, {
    method: payload === undefined ? 'GET' : 'POST', cache: 'no-store', headers: { ...(token ? { Authorization:`Bearer ${token}` } : {}), ...(payload !== undefined ? { 'Content-Type':'application/json' } : {}) }, body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The sender inbox is unavailable. Try again shortly.');
  return data as T;
}
function label(item: Item) {
  if (item.revoked_at) return 'Revoked';
  if (item.burned_at) return 'One-time gift opened';
  if (Date.parse(item.expires_at) <= Date.now()) return 'Expired';
  if (item.finished_at) return 'Finished';
  if (item.opened_at) return 'Opened';
  if (item.reveal_at && Date.parse(item.reveal_at) > Date.now()) return 'Scheduled';
  return 'Waiting to be opened';
}

export default function SenderInbox({ legacyToken, onClose }: { legacyToken?: string; onClose: () => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [pending, setPending] = useState(false);
  const access = session?.access_token;

  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data }) => { if (live) setSession(data.session); });
    const { data } = supabase.auth.onAuthStateChange((_, update) => setSession(update));
    return () => { live = false; data.subscription.unsubscribe(); };
  }, []);

  const refresh = useCallback(async (token: string) => {
    const data = await send<{ shares: Item[] }>('sender-list', token);
    setItems(data.shares ?? []);
  }, []);

  useEffect(() => {
    if (!access) { setItems([]); return; }
    void refresh(access).catch((error: Error) => setProblem(error.message));
  }, [access, refresh]);

  useEffect(() => {
    if (!legacyToken) { setStatus(null); return; }
    let live = true;
    void send<Status>('status', undefined, { token: legacyToken }).then(data => { if (live) setStatus(data); }).catch((error: Error) => { if (live) setProblem(error.message); });
    return () => { live = false; };
  }, [legacyToken]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setProblem(''); setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOtp({ email:email.trim(), options:{ emailRedirectTo:`${location.origin}/bloom?inbox=1` } });
      if (error) throw error;
      setMessage('Check your inbox for the Bloom sign-in link.');
    } catch { setProblem('Couldn’t send the sign-in email. Check the address and try again shortly.'); }
    finally { setPending(false); }
  }

  async function operate(operation: 'extend' | 'revoke' | 'claim', slug?: string) {
    if (!access || pending) return;
    if (operation === 'revoke' && !window.confirm('Revoke this gift link? The recipient will no longer be able to open it.')) return;
    setPending(true); setMessage(''); setProblem('');
    try {
      if (operation === 'claim') await send('sender-claim', access, { token: legacyToken });
      else await send('sender-manage', access, { operation, slug, ...(operation === 'extend' ? { expiry_option: '30d' } : {}) });
      await refresh(access);
      setMessage(operation === 'claim' ? 'Added to your sender inbox.' : operation === 'extend' ? 'The link was extended.' : 'The link was revoked.');
    } catch (err) { setProblem((err as Error).message); }
    finally { setPending(false); }
  }

  async function resend(item: Item) {
    const url = `${location.origin}/s/${item.slug}`;
    try {
      if (navigator.share) await navigator.share({ title:'A Bloom for you', url });
      else { await navigator.clipboard.writeText(url); setMessage('Gift link copied.'); }
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setProblem('Couldn’t copy the link. Open the gift and copy its address.'); }
  }

  return <section className="bloom-inbox" aria-labelledby="bloom-inbox-title">
    <div className="bloom-inbox-head"><div><h2 id="bloom-inbox-title">Sender inbox</h2><p>Keep your gifts, opening dates, and replies in one place.</p></div><button type="button" aria-label="Close sender inbox" onClick={onClose}><X size={16} aria-hidden="true"/></button></div>
    {!session ? <form onSubmit={signIn}><label className="bloom-field"><span>Email address</span><input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required maxLength={254}/></label><button type="submit" disabled={pending}><Mail size={16} aria-hidden="true"/> Email me a sign-in link</button></form>
      : <div className="bloom-inbox-actions"><button type="button" onClick={() => access && void refresh(access).catch((err: Error) => setProblem(err.message))}>Refresh</button><button type="button" onClick={() => { void supabase.auth.signOut().then(({ error }) => { if (error) setProblem('Couldn’t sign out. Try again.'); }); }}>Sign out</button></div>}
    {status && <article className="bloom-share-result"><h3>{status.share.recipient_name || 'Saved gift'}</h3><p>{label(status.share)}</p>{status.reactions?.map(reaction => <p key={reaction.id}>{reaction.emoji} {reaction.reply_note}</p>)}{session && <button type="button" onClick={() => void operate('claim', status.share.slug)} disabled={pending}>Save this gift to my inbox</button>}</article>}
    {session && !items.length && !problem && <p>New gifts you create while signed in will appear here.</p>}
    {session && items.length > 0 && <div className="bloom-inbox-list">{items.map(item => <article key={item.slug}><h3>{item.recipient_name || 'A Bloom'}</h3><p>{label(item)} · closes {new Date(item.expires_at).toLocaleDateString()}</p><div className="bloom-inbox-actions">
      {!item.revoked_at && !item.burned_at && <><a className="bloom-outline" href={`/s/${item.slug}`} target="_blank" rel="noreferrer">Gift link <ArrowUpRight size={14} aria-hidden="true"/></a><button type="button" disabled={pending} onClick={() => void resend(item)}>Resend</button><button type="button" disabled={pending} onClick={() => void operate('extend', item.slug)}>Extend</button><button type="button" disabled={pending} onClick={() => void operate('revoke', item.slug)}>Revoke</button></>}
      </div>{item.reactions?.map(reaction => <p key={reaction.id}>{reaction.emoji} {reaction.reply_note}</p>)}</article>)}</div>}
    {message && <p role="status">{message}</p>}{problem && <p className="bloom-alert" role="alert">{problem}</p>}
  </section>;
}
