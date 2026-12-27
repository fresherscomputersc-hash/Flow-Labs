'use client';

import { useId, useState, type FormEvent } from 'react';
import { Flower2, Heart, Smile, Sparkles } from 'lucide-react';
import styles from './RecipientStationery.module.css';

const reactions = [
  { emoji: '❤️', label: 'Heart', Icon: Heart },
  { emoji: '✨', label: 'Sparkle', Icon: Sparkles },
  { emoji: '🥹', label: 'Touched', Icon: Smile },
  { emoji: '🌸', label: 'Flower', Icon: Flower2 },
] as const;

export function RecipientReaction({ onSend, preview }: { onSend: (emoji: string, replyNote: string | null) => Promise<void>; preview: boolean }) {
  const group = useId();
  const [emoji, setEmoji] = useState<string>(reactions[0].emoji);
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'sending' || status === 'sent') return;
    setStatus('sending');
    try {
      await onSend(emoji, reply.trim() || null);
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading}>Send something back</h2>
      {status === 'sent' ? (
        <p role="status" className={styles.copy}>{preview ? 'That’s how a reply looks. Nothing was sent.' : reply.trim() ? 'Your reaction and note were sent.' : 'Your reaction was sent.'}</p>
      ) : (
        <form className={styles.form} onSubmit={(event) => void send(event)}>
          <fieldset disabled={status === 'sending'}>
            <legend>Choose a reaction</legend>
            <div className={styles.reactionChoices}>
              {reactions.map(({ emoji: value, label, Icon }) => (
                <label key={value} className={`${styles.secondary} ${styles.reactionChoice}`}>
                  <input className={styles.visuallyHidden} type="radio" name={group} value={value} checked={emoji === value} onChange={() => setEmoji(value)} />
                  <Icon size={16} aria-hidden="true" /> {label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={styles.field}>
            Add a note (optional)
            <textarea rows={2} className={styles.input} value={reply} onChange={(event) => setReply(event.target.value)} maxLength={160} disabled={status === 'sending'} />
          </label>
          <button type="submit" className={styles.button} disabled={status === 'sending'}>
            {status === 'sending' ? 'Sending…' : preview ? 'Preview reaction' : 'Send reaction'}
          </button>
          {status === 'error' && <p role="alert" className={styles.error}>Couldn’t send your reaction. Your note is still here; try again.</p>}
        </form>
      )}
    </section>
  );
}
