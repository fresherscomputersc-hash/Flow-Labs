'use client';

import { useEffect, useRef, useState } from 'react';
import { Flower2 } from 'lucide-react';
import type { BloomShareRecord, FlowerType } from '@/lib/bloom-data';
import { FLOWERS } from '@/lib/bloom-data';
import { BotanicalStill } from './botanical-still';
import { RecipientLetter } from './RecipientLetter';
import { postBloom } from './RecipientStationery';
import styles from './RecipientStationery.module.css';
import gardenStyles from './GardenBouquet.module.css';

export type GardenStem = { record: BloomShareRecord; access_token: string };

function Arrangement({ flowers }: { flowers: FlowerType[] }) {
  return (
    <div className={styles.artShell}>
      <div className={gardenStyles.arrangement} role={flowers.length > 0 ? 'img' : undefined} aria-label={flowers.length > 0 ? 'Flowers arranged in a bouquet' : undefined} aria-hidden={!flowers.length || undefined}>
        {flowers.map((flower, i) => <div className={gardenStyles.flower} key={`${flower}-${i}`}><BotanicalStill flowerType={flower} isOpen /></div>)}
        {!flowers.length && <div className="absolute inset-0 grid place-items-center" style={{ color: 'var(--accent)' }}><Flower2 size={82} strokeWidth={.85} /></div>}
      </div>
    </div>
  );
}

function StemNote({ stem, i }: { stem: GardenStem; i: number }) {
  const [{ record, access_token }, setOpened] = useState(stem);
  const [finished, setFinished] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const name = FLOWERS[record.flower_type]?.name ?? 'Flower';

  async function refresh() {
    const response = await postBloom('open', { slug: record.slug, access_token });
    if (!response.ok) throw new Error('Could not refresh stem');
    const opened = await response.json() as GardenStem;
    if (opened.record?.slug !== record.slug || !opened.access_token) throw new Error('Stem media unavailable');
    setOpened(opened);
  }

  async function finish() {
    setSending(true);
    setError(false);
    try {
      const response = await postBloom('finish', { slug: record.slug, access_token });
      if (!response.ok) throw new Error('Could not finish');
      setFinished(true);
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <article id={`garden-stem-${i + 1}`} tabIndex={-1} className={`${styles.spread} ${gardenStyles.stem}`}>
      <figure className={styles.artShell}>
        <div className={`${styles.artwork} ${gardenStyles.stemArt}`} role="img" aria-label={`${name} artwork`}>
          <BotanicalStill flowerType={record.flower_type} isOpen />
        </div>
        <figcaption className={styles.artCaption}>{name}</figcaption>
      </figure>
      <div>
        <h2 className={styles.subheading} dir="auto">{record.sender_name ? `A stem from ${record.sender_name}` : `${name} for you`}</h2>
        <RecipientLetter Heading="h3" record={record} reloadMedia={refresh} />
        <div className={styles.section}>
          {finished ? <p className={styles.copy} role="status">Note read.</p> : <button type="button" className={styles.secondary} onClick={() => void finish()} disabled={sending}>{sending ? 'Finishing…' : 'Finish reading this stem'}</button>}
          {error && <p className={styles.error} role="alert">Couldn’t mark the note as read. You can try again.</p>}
        </div>
      </div>
    </article>
  );
}

export function GardenBouquet({ title, recipient, count, stems, opening, issue, onOpen }: {
  title?: string | null;
  recipient?: string | null;
  count: number;
  stems: GardenStem[] | null;
  opening: boolean;
  issue: string | null;
  onOpen: () => void;
}) {
  const ready = Boolean(stems?.length);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (ready) heading.current?.focus({ preventScroll: true }); }, [ready]);
  return (
    <>
      <section className={styles.spread}>
        <Arrangement flowers={stems?.slice(0, 5).map((stem) => stem.record.flower_type) ?? []} />
        <div className={styles.sheet}>
          <h1 ref={heading} tabIndex={-1} className={styles.heading} dir="auto">{title || 'A bouquet for you'}</h1>
          {recipient && <p className={styles.from} dir="auto">For {recipient}</p>}
          <div className={styles.section}>
            {stems?.length ? (
              <>
                <p className={styles.copy}>{stems.length === 1 ? 'One stem, with a note for you.' : `${stems.length} stems, each with a note for you.`}</p>
                <nav aria-label="Bouquet stem notes" className={gardenStyles.index}>
                  {stems.map(({ record }, i) => (
                    <a className={styles.secondary} key={record.id} href={`#garden-stem-${i + 1}`} dir="auto">
                      {record.sender_name ? `From ${record.sender_name}` : `Stem ${i + 1}`}
                    </a>
                  ))}
                </nav>
              </>
            ) : count > 0 ? (
              <>
                <p className={styles.copy}>Your bouquet is ready. Open it to see every stem and read the notes together.</p>
                <button type="button" className={styles.button} style={{ marginTop: '.85rem' }} onClick={onOpen} disabled={opening}>
                  <Flower2 size={18} aria-hidden="true" /> {opening ? 'Opening bouquet…' : 'Open the bouquet'}
                </button>
              </>
            ) : <p className={styles.copy}>No stems were added before the opening time.</p>}
            {issue && <p className={styles.error} role="status" style={{ marginTop: '.65rem' }}>{issue}</p>}
            {issue && ready && <button type="button" className={styles.secondary} style={{ marginTop: '.65rem' }} onClick={onOpen} disabled={opening}>{opening ? 'Checking…' : 'Retry unopened stems'}</button>}
          </div>
        </div>
      </section>
      {stems && stems.length > 0 && <section aria-label="Notes from this bouquet" className={gardenStyles.stems}>{stems.map((stem, i) => <StemNote key={stem.record.id} stem={stem} i={i} />)}</section>}
    </>
  );
}
