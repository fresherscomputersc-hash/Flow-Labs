'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDownRight, ArrowUpRight, AudioLines, Check, ChevronDown, Copy, Expand, Flower2, Gift, ImagePlus, Mail, Pause, Play, QrCode, RotateCcw, Send, Volume2, X } from 'lucide-react';
import { nanoid } from 'nanoid';
import { supabase } from '@/lib/supabase';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import { AUDIO_PRESETS, ARRANGEMENT_OPTIONS, BLOOM_THEMES, EXPIRY_OPTIONS, FLOWERS, LANG_TO_BCP47, MESSAGE_PRESETS, PHOTO_SUBJECT_OPTIONS, PIXEL_STYLE_OPTIONS, STYLE_OPTIONS, type AnimationStyle, type AudioPreset, type BloomArrangement, type BloomShareRecord, type BloomTheme, type ExpiryOption, type FlowerType, type MessageType, type PhotoSubject, type PixelStyle } from '@/lib/bloom-data';
import { BLOOM_PREVIEW_KEY, giftDates, mediaType, telegramShare, whatsappShare } from '@/components/bloom/studio-utils';
import VoiceRecorder from '@/components/bloom/VoiceRecorder';
import GiftCardModal from '@/components/bloom/GiftCardModal';
import PhotoPrep from '@/components/bloom/PhotoPrep';
import SenderInbox from '@/components/bloom/SenderInbox';

const BotanicalCanvas = dynamic(() => import('@/components/bloom/BotanicalBloomCanvas'), { ssr: false, loading: () => <div className="bloom-stage-loading"><Flower2 aria-hidden="true" size={52} strokeWidth={1}/><span>Preparing the flower</span></div> });
const MessageFlower = dynamic(() => import('@/components/bloom/MessageFlowerCanvas'), { ssr: false });
const CrispPhoto = dynamic(() => import('@/components/bloom/CrispPhotoReveal'), { ssr: false });
const Characters = dynamic(() => import('@/components/bloom/AsciiBloomCanvas'), { ssr: false });
const Constellation = dynamic(() => import('@/components/bloom/BloomCanvas'), { ssr: false });

const flowerCopy: Record<FlowerType, string> = { rose:'Layered & soft', sunflower:'Warm & open', lotus:'Quiet & sculptural', sakura:'Delicate & airy' };
const occasionOrder: MessageType[] = ['love', 'birthday', 'thank_you', 'miss_you', 'sorry', 'anniversary', 'congrats', 'get_well', 'custom'];
type MediaKind = 'photo' | 'photo_2' | 'audio' | 'voice_note';
type LocalFile = { file: File; url: string };
type Prepared = { bucket: string; uploadGrant: string; uploads: { kind: MediaKind; path: string; token: string; mime: string }[] };
type Created = { slug: string; expires_at: string; view_token?: string; bookmarked?: boolean };
type Garden = { slug: string; reveal_at?: string; accepting: boolean };

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

async function bloomRequest<T>(action: string, body?: unknown, token?: string, query?: Record<string, string>): Promise<T> {
  const params = new URLSearchParams({ action, ...query });
  const response = await fetch(`/api/bloom?${params}`, { method: body === undefined ? 'GET' : 'POST', cache: 'no-store', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? 'The studio could not be reached. Your draft is still here.');
  return data as T;
}

function useDraftFile() {
  const [current, setCurrent] = useState<LocalFile | null>(null);
  const setFile = useCallback((file: File | null) => setCurrent(file ? { file, url: URL.createObjectURL(file) } : null), []);
  useEffect(() => () => { if (current) URL.revokeObjectURL(current.url); }, [current]);
  return [current, setFile] as const;
}

function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return <label className="bloom-field"><span>{label}</span>{children}{help && <small>{help}</small>}</label>;
}

function Group({ title, children, number }: { title: string; children: ReactNode; number: string }) {
  return <section className="bloom-group" aria-label={title}><h2><span aria-hidden="true">{number}</span>{title}</h2>{children}</section>;
}

export default function BloomStudioPage() {
  const [flower, setFlower] = useState<FlowerType>('rose');
  const [arrangement, setArrangement] = useState<BloomArrangement>('single');
  const [style, setStyle] = useState<AnimationStyle>('botanical');
  const [theme, setTheme] = useState<BloomTheme>('default');
  const [photoSubject, setPhotoSubject] = useState<PhotoSubject>('portrait');
  const [pixelStyle, setPixelStyle] = useState<PixelStyle>('halftone');
  const [message, setMessage] = useState<MessageType>('love');
  const [language, setLanguage] = useState('');
  const [phrase, setPhrase] = useState('');
  const [recipient, setRecipient] = useState('');
  const [sender, setSender] = useState('');
  const [note, setNote] = useState('');
  const [primary, setPrimary] = useDraftFile();
  const [secondary, setSecondary] = useDraftFile();
  const [track, setTrack] = useDraftFile();
  const [voice, setVoice] = useState<{ blob: Blob; url: string } | null>(null);
  const [preset, setPreset] = useState<AudioPreset | ''>('');
  const [listening, setListening] = useState(false);
  const [reveal, setReveal] = useState('');
  const [expiry, setExpiry] = useState<ExpiryOption>('30d');
  const [pin, setPin] = useState('');
  const [hint, setHint] = useState('');
  const [burn, setBurn] = useState(false);
  const [progress, setProgress] = useState(.68);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [inbox, setInbox] = useState(false);
  const [garden, setGarden] = useState<Garden | null>(null);
  const [gardenRequested, setGardenRequested] = useState(false);
  const [gardenInvite, setGardenInvite] = useState('');
  const [created, setCreated] = useState<Created | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{ flower: FlowerType; recipient: string; sender: string; garden?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [cardOpen, setCardOpen] = useState(false);
  const [tracker, setTracker] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);
  const engine = useRef<BloomAudioEngine | null>(null);
  const presetInfo = MESSAGE_PRESETS[message];
  const selectedPhrase = presetInfo.phrases.find(p => p.lang === language) ?? presetInfo.phrases[0];
  const messageText = phrase.trim() || (message === 'custom' ? '' : selectedPhrase?.text ?? presetInfo.label);
  const languageTag = LANG_TO_BCP47[language || 'English'];

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setInbox(q.get('inbox') === '1' || Boolean(q.get('status')));
    setTracker(q.get('status') || '');
    const slug = q.get('garden');
    if (slug) {
      setGardenRequested(true);
      const invite = new URLSearchParams(window.location.hash.slice(1)).get('invite_token') || '';
      setGardenInvite(invite);
      if (!invite) setError('Open the invitation link from the bouquet host to add a flower.');
      else void bloomRequest<{ garden: Garden }>('garden-invite', { slug, invite_token: invite }).then(data => setGarden(data.garden)).catch((err: Error) => setError(err.message));
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    engine.current = new BloomAudioEngine();
    return () => engine.current?.stop();
  }, []);

  useEffect(() => {
    if (!playing || reduce || (style !== 'botanical' && style !== 'constellation' && style !== 'typographic')) return;
    let frame = 0;
    const startedAt = performance.now();
    const start = progress;
    const tick = (time: number) => {
      const next = Math.min(1, start + (time - startedAt) / 10_000);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // A playback run starts at the last settled progress. Scrubbing stops the run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, reduce, style]);

  const chapters = primary
    ? ([['Bud', 0], ['Opening', 0.46], ['In bloom', 0.68], [photoSubject === 'eye' ? 'Eye reveal' : 'Pixel reveal', 0.96]] as const)
    : ([['Bud', 0], ['Opening', 0.46], ['In bloom', 0.68]] as const);
  const showPhotoStage = Boolean(primary) && (style === 'ascii_portrait' || progress >= 0.74);

  const scrub = (next: number) => { setPlaying(false); setProgress(next); };
  const toggleAudio = () => {
    if (!engine.current) return;
    if (listening) { engine.current.stop(); setListening(false); return; }
    if (track) engine.current.startCustomUrl(track.url);
    else if (preset) engine.current.startPreset(preset);
    else return;
    setListening(true);
  };
  const resetAudio = () => { engine.current?.stop(); setListening(false); };

  function onVoice(blob: Blob | null, url: string | null) {
    setVoice(blob && url ? { blob, url } : null);
  }

  function chooseAudio(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024 || !['audio/mp4','audio/wav','audio/mpeg'].includes(mediaType(file, file.name))) {
      setError('Choose an MP3, WAV or M4A file up to 10 MB.');
      return;
    }
    resetAudio(); setError(''); setTrack(file);
  }

  const timeOptions = () => giftDates(reveal, EXPIRY_OPTIONS.find(x => x.id === expiry)?.hours ?? 720);

  function checkDraft() {
    if (gardenRequested && !garden?.accepting) throw new Error('This bouquet is not accepting flowers from this link.');
    if (!messageText) throw new Error('Write the line you want the recipient to see.');
    if (style === 'ascii_portrait' && !primary) throw new Error('Add a photo for Photo Portrait, or pick a different style.');
    if (secondary && !primary) throw new Error('Add the first photo before adding a second.');
    if (pin && !/^\d{4,12}$/.test(pin)) throw new Error('Use a PIN of 4 to 12 digits.');
    return timeOptions();
  }

  function preview() {
    setError('');
    try {
      const dates = checkDraft();
      const record: BloomShareRecord = {
        id: 'preview', slug: 'preview', flower_type: flower, message_type: message, animation_style: style, theme,
        arrangement, photo_subject: photoSubject, pixel_style: pixelStyle,
        recipient_name: recipient.trim() || null, sender_name: sender.trim() || null, custom_note: note.trim() || null,
        message_phrase: messageText, message_language: languageTag, photo_url: primary?.url ?? null, photo_url_2: secondary?.url ?? null,
        audio_url: track?.url ?? null, audio_preset: track ? null : preset || null, voice_note_url: voice?.url ?? null,
        reveal_at: dates.revealAt, burn_after_read: burn, pin_hint: pin ? hint || null : null, expires_at: dates.expiresAt, created_at: new Date().toISOString(),
      };
      sessionStorage.setItem(BLOOM_PREVIEW_KEY, JSON.stringify({ record, previewPin: pin || undefined }));
      const tab = window.open('/s?preview=1', '_blank');
      if (!tab) throw new Error('Allow pop-ups for Bloom, then try the preview again.');
    } catch (err) { setError((err as Error).message); }
  }

  async function makeGift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(''); setFeedback('');
    try {
      const dates = checkDraft();
      setSaving(true);
      const slug = nanoid(20);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const files: { kind: MediaKind; blob: Blob; mime: string }[] = [];
      if (primary) files.push({ kind:'photo', blob:primary.file, mime:primary.file.type });
      if (secondary) files.push({ kind:'photo_2', blob:secondary.file, mime:secondary.file.type });
      if (track) files.push({ kind:'audio', blob:track.file, mime:mediaType(track.file, track.file.name) });
      if (voice) files.push({ kind:'voice_note', blob:voice.blob, mime:mediaType(voice.blob) });
      const paths: Partial<Record<MediaKind, string>> = {};
      let grant: string | undefined;
      if (files.length) {
        const prepared = await bloomRequest<Prepared>('prepare-upload', { slug, files: files.map(({ kind, blob, mime }) => ({ kind, mime, size: blob.size })) }, token);
        grant = prepared.uploadGrant;
        for (const upload of prepared.uploads) {
          const local = files.find(file => file.kind === upload.kind);
          if (!local) continue;
          const { error: uploadError } = await supabase.storage.from(prepared.bucket).uploadToSignedUrl(upload.path, upload.token, local.blob.slice(0, local.blob.size, upload.mime), { contentType: upload.mime, cacheControl: '0' });
          if (uploadError) throw new Error('A file did not upload. Your draft is still here; try again.');
          paths[local.kind] = upload.path;
        }
        if (Object.keys(paths).length !== files.length) throw new Error('The studio did not accept every file. Your draft is still here.');
      }
      const result = await bloomRequest<Created>('create', {
        slug, flower_type: flower, animation_style: style, theme, arrangement, photo_subject: photoSubject, pixel_style: pixelStyle, message_type: message,
        message_phrase: messageText, message_language: languageTag, recipient_name: recipient.trim() || null, sender_name: sender.trim() || null, custom_note: note.trim() || null,
        ...(files.length ? { media_paths: paths, uploadGrant: grant } : {}),
        audio_preset: track ? null : preset || null, reveal_at: garden ? null : dates.revealAt,
        ...(garden ? { garden_slug: garden.slug, invite_token: gardenInvite } : { expiry_option: expiry, burn_after_read: burn, pin: pin || null, pin_hint: pin ? hint.trim() || null : null }),
      }, token);
      setCreated(result);
      setCreatedInfo({ flower, recipient, sender, garden: garden?.slug });
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) { setError((err as Error).message); }
    finally { setSaving(false); }
  }

  const shareUrl = created ? `${typeof window === 'undefined' ? 'https://www.theflowlabs.online' : window.location.origin}${createdInfo?.garden ? `/g/${createdInfo.garden}` : `/s/${created.slug}`}` : '';
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setFeedback('Copied to clipboard.'); }
    catch { setFeedback('Select the link above and copy it manually.'); }
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title:'A Bloom for you', text:'I made something for you.', url: shareUrl });
      else await copy(shareUrl);
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) await copy(shareUrl); }
  }

  return <div className="bloom-studio">
    <header className="bloom-mast"><a className="bloom-signature" href="/bloom"><Flower2 aria-hidden="true" size={21} strokeWidth={1.35}/>Bloom<em className="bloom-beta-badge">Beta</em><span> / Gift Studio</span></a><nav aria-label="Bloom"><a href="/g?host=1">Group bouquet <ArrowUpRight size={14} aria-hidden="true"/></a><button type="button" onClick={() => setInbox(!inbox)} aria-expanded={inbox}><Mail size={16} aria-hidden="true"/> Sender inbox</button></nav></header>
    {inbox && <SenderInbox legacyToken={tracker} onClose={() => setInbox(false)}/>}
    <div className={`bloom-workbench${expanded ? ' bloom-expanded' : ''}`}>
      <section className="bloom-preview" aria-label="Live gift preview">
        <div className="bloom-preview-top"><span>{showPhotoStage ? (photoSubject === 'eye' ? 'Eye print' : 'Pixel print') : `${FLOWERS[flower].name}${arrangement === 'bouquet' ? ' bouquet' : ''} · ${STYLE_OPTIONS.find(item => item.id === style)?.shortLabel ?? '3D'}`}</span><button type="button" onClick={() => setExpanded(!expanded)} aria-pressed={expanded}><Expand size={15} aria-hidden="true"/>{expanded ? 'Back to studio' : 'Expand preview'}</button></div>
        <div className="bloom-stage" data-theme={theme}>
          {showPhotoStage && primary ? (
            <CrispPhoto photoUrl={primary.url} subject={photoSubject} pixelStyle={pixelStyle} progress={style === 'ascii_portrait' ? Math.min(1, Math.max(0.25, progress / 0.85)) : Math.min(1, Math.max(0, (progress - 0.74) / 0.24))} className="bloom-renderer"/>
          ) : style === 'ascii_portrait' && !primary ? (
            <div className="bloom-stage-loading"><ImagePlus aria-hidden="true" size={43} strokeWidth={1.2}/><span>Add a photo or eye close-up to see it rendered here.</span><a href="#bloom-media">Go to photos <ArrowDownRight size={14} aria-hidden="true"/></a></div>
          ) : style === 'botanical' ? (
            <BotanicalCanvas flowerType={flower} arrangement={arrangement} theme={theme} progress={progress} isPlaying={false} interactive className="bloom-renderer"/>
          ) : style === 'typographic' ? (
            <MessageFlower flowerType={flower} arrangement={arrangement} messageType={message} theme={theme} customPhrase={phrase.trim() || (message === 'custom' ? '' : selectedPhrase?.text)} customLanguage={language || 'English'} progress={progress} isPlaying={false} className="bloom-renderer"/>
          ) : style === 'constellation' ? (
            <Constellation animationStyle="constellation" flowerType={flower} messageType={message} theme={theme} progress={progress} isPlaying={false} showOverlays={false} className="bloom-renderer"/>
          ) : (
            <Characters mode={style === 'ascii_heart' ? 'ascii_heart' : 'ascii_letter'} messageType={message} theme={theme} progress={progress} isPlaying={playing && !reduce} onProgressChange={setProgress} photoUrl={primary?.url} className="bloom-renderer"/>
          )}
        </div>
        <div className="bloom-proof"><div><span>{recipient.trim() ? `For ${recipient.trim()}` : 'A Bloom for someone'}</span><p lang={languageTag ?? undefined} dir="auto">{messageText || 'Your words go here.'}</p></div><div className="bloom-scrub"><button type="button" aria-label={playing ? 'Pause animation' : 'Play animation'} onClick={() => { if (reduce) { scrub(progress >= .65 ? 0 : .68); return; } if (!playing && progress >= (primary ? .98 : .68)) setProgress(0); setPlaying(!playing); }}>{playing ? <Pause size={16}/> : <Play size={16}/>}</button><button type="button" aria-label="Reset to bud" onClick={() => scrub(0)}><RotateCcw size={15}/></button><label><span className="bloom-visually-hidden">Flower animation position</span><input type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={event => scrub(Number(event.target.value) / 1000)}/></label></div></div>
        <div className="bloom-chapters" aria-label="Preview stages">{chapters.map(([label, point]) => <button key={label} aria-pressed={Math.abs(progress-point) < .05} type="button" onClick={() => scrub(point)}>{label}</button>)}</div>
      </section>
      <form className="bloom-editor" onSubmit={makeGift}>
        <div className="bloom-editor-intro"><h1>{garden ? 'Add your flower.' : 'Make a Bloom.'}</h1><p>{garden ? <>Contribute to this bouquet{garden.reveal_at ? `, opening ${dateLabel(garden.reveal_at)}` : ''}.</> : 'Pick a flower or bouquet, weave a note in 12 languages, or end with a crisp pixel or eye print.'}</p><div className="bloom-beta-note"><span>Public Beta · Free, no account needed.</span><a href="mailto:hello@theflowlabs.online?subject=Bloom%20Beta%20Feedback">Send feedback</a></div></div>
        <fieldset disabled={saving}>
          <Group title="Choose a flower" number="1">
            <div className="bloom-flower-grid">{(Object.keys(FLOWERS) as FlowerType[]).map(id => <button type="button" key={id} aria-pressed={flower === id} onClick={() => { setFlower(id); if (style === 'ascii_portrait') setStyle('botanical'); scrub(.68); }}><span className={`bloom-petal bloom-petal-${id}`} aria-hidden="true"/><span>{FLOWERS[id].name}<small>{flowerCopy[id]}</small></span></button>)}</div>
            <div className="bloom-arrangement-list" role="group" aria-label="Arrangement">{ARRANGEMENT_OPTIONS.map(opt => <button type="button" key={opt.id} aria-pressed={arrangement === opt.id} title={opt.hint} onClick={() => { setArrangement(opt.id); scrub(.68); }}>{opt.label}</button>)}</div>
            <div className="bloom-style-list" aria-label="Visual style">{STYLE_OPTIONS.map(item => <button key={item.id} type="button" aria-pressed={style === item.id} title={item.hint} onClick={() => { setStyle(item.id); scrub(item.id === 'ascii_letter' ? 0 : .68); }}>{item.shortLabel}</button>)}</div>
            <div className="bloom-theme-list" aria-label="Mood">{Object.values(BLOOM_THEMES).map(mood => <button type="button" title={mood.name} key={mood.id} aria-pressed={theme === mood.id} onClick={() => setTheme(mood.id)}><i aria-hidden="true" style={{ background: mood.swatch }}/>{mood.name}</button>)}</div>
          </Group>
          <Group title="Say something" number="2">
            <div className="bloom-occasions" aria-label="Occasion">{occasionOrder.map(id => <button type="button" key={id} aria-pressed={message === id} onClick={() => { setMessage(id); setPhrase(''); setLanguage(''); }}>{MESSAGE_PRESETS[id].shortLabel}</button>)}</div>
            <div className="bloom-two"><Field label="To"><input value={recipient} onChange={event => setRecipient(event.target.value)} maxLength={40} placeholder="Their name" autoComplete="off"/></Field><Field label="From"><input value={sender} onChange={event => setSender(event.target.value)} maxLength={40} placeholder="Your name" autoComplete="off"/></Field></div>
            <div className="bloom-two bloom-language-row"><Field label="Greeting"><input value={phrase} maxLength={120} onChange={event => setPhrase(event.target.value)} placeholder={message === 'custom' ? 'Write your greeting' : selectedPhrase?.text} dir="auto"/></Field><Field label="Language"><select value={language} onChange={event => setLanguage(event.target.value)}><option value="">English</option>{(message === 'custom' ? Object.keys(LANG_TO_BCP47) : [...new Set(presetInfo.phrases.map(p => p.lang))]).filter(l => l !== 'English').map(l => <option key={l}>{l}</option>)}</select></Field></div>
            <Field label="A note for them"><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={160} rows={3} placeholder="A detail only the two of you would know." dir="auto"/><small className="bloom-note-count">{note.length}/160</small></Field>
          </Group>
          <Group title="Make it theirs" number="3">
            <div id="bloom-media" className="bloom-media">
              <div className="bloom-arrangement-list" role="group" aria-label="Photo subject">
                {PHOTO_SUBJECT_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={photoSubject === opt.id}
                    title={opt.hint}
                    onClick={() => {
                      setPhotoSubject(opt.id);
                      setPixelStyle(opt.id === 'eye' ? 'braille' : 'halftone');
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <PhotoPrep
                label={photoSubject === 'eye' ? 'Eye close-up (cropped to 2.8:1 & shown only as dots/ASCII)' : 'Photo reveal at the end of the bloom (shown only as dots/ASCII)'}
                file={primary?.file ?? null}
                subject={photoSubject}
                onChange={(file) => { setPrimary(file); if (file) scrub(0.96); }}
              />
              {primary && (
                <>
                  <div className="bloom-style-list" role="group" aria-label="Pixel print style">
                    {PIXEL_STYLE_OPTIONS.map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={pixelStyle === opt.id}
                        title={opt.hint}
                        onClick={() => { setPixelStyle(opt.id); scrub(0.96); }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="bloom-mini-preview" style={{ aspectRatio: photoSubject === 'eye' ? '2.8 / 1' : '4 / 5' }}>
                    <CrispPhoto photoUrl={primary.url} subject={photoSubject} pixelStyle={pixelStyle} progress={1} compact />
                  </div>
                  <p className="bloom-privacy-tip">Only the stylized print is shown to the recipient (original EXIF metadata is stripped). Consider adding a PIN or Open once for close-up photos.</p>
                </>
              )}
              {photoSubject !== 'eye' && (
                <PhotoPrep label="Second photo (optional)" file={secondary?.file ?? null} subject="portrait" onChange={setSecondary}/>
              )}
            </div>
            <div className="bloom-audio-row"><Field label="Background sound"><select value={preset} onChange={event => { resetAudio(); setPreset(event.target.value as AudioPreset | ''); }}><option value="">No background sound</option>{AUDIO_PRESETS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><button type="button" className="bloom-outline" disabled={!preset && !track} onClick={toggleAudio}><Volume2 size={15} aria-hidden="true"/>{listening ? 'Stop' : 'Listen'}</button></div>
            <div className="bloom-file-row"><label className="bloom-upload"><AudioLines size={17} aria-hidden="true"/> {track ? track.file.name : 'Add your own audio'}<input type="file" accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a" onChange={event => { chooseAudio(event.target.files?.[0]); event.target.value = ''; }}/></label>{track && <button className="bloom-plain" type="button" onClick={() => { resetAudio(); setTrack(null); }}>Remove audio</button>}</div>
            <VoiceRecorder onRecorded={onVoice} existingUrl={voice?.url ?? null}/>
          </Group>
          {!garden && <details className="bloom-delivery"><summary>Delivery & privacy <ChevronDown size={17} aria-hidden="true"/></summary><div>
            <div className="bloom-two"><Field label="Open on" help="Uses the time zone on this device."><input type="datetime-local" value={reveal} onChange={event => setReveal(event.target.value)}/></Field><Field label="Link stays open for" help="Starts when the gift is ready to open."><select value={expiry} onChange={event => setExpiry(event.target.value as ExpiryOption)}>{EXPIRY_OPTIONS.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></Field></div>
            <div className="bloom-two"><Field label="PIN (optional)"><input inputMode="numeric" maxLength={12} autoComplete="off" value={pin} onChange={event => setPin(event.target.value.replace(/\D/g,''))} placeholder="4–12 digits"/></Field><Field label="PIN hint"><input maxLength={80} disabled={!pin} value={hint} onChange={event => setHint(event.target.value)} placeholder="A clue only they’d know"/></Field></div>
            <label className="bloom-check"><input type="checkbox" checked={burn} onChange={event => setBurn(event.target.checked)}/><span>Open once <small>The recipient can finish the gift in that visit. The link won’t open a second time.</small></span></label>
          </div></details>}
          {error && <p className="bloom-alert" role="alert">{error}</p>}
          {gardenRequested && !garden?.accepting && <p className="bloom-alert" role="alert">This bouquet isn’t accepting flowers from this link.</p>}
          <div className="bloom-editor-actions"><button type="button" className="bloom-outline" onClick={preview}>Preview as recipient <ArrowUpRight size={15} aria-hidden="true"/></button><button type="submit" className="bloom-primary" disabled={gardenRequested && !garden?.accepting}><Gift size={17} aria-hidden="true"/>{saving ? 'Preparing your gift…' : garden ? 'Add to bouquet' : 'Create share link'}</button></div>
        </fieldset>
        {created && createdInfo && <div ref={resultRef} tabIndex={-1} className="bloom-share-result"><h2>{createdInfo.garden ? 'Your flower is in the bouquet.' : 'Your Bloom is ready.'}</h2><p>{createdInfo.garden ? 'The recipient can open the bouquet at its scheduled time.' : `The link is available until ${dateLabel(created.expires_at)}.`}</p>
          {!createdInfo.garden && <><label className="bloom-field"><span>Gift link</span><input readOnly value={shareUrl} onFocus={event => event.currentTarget.select()}/></label><div className="bloom-share-actions"><button type="button" onClick={() => void share()}><Send size={16} aria-hidden="true"/> Share</button><button type="button" onClick={() => void copy(shareUrl)}><Copy size={16} aria-hidden="true"/> Copy</button><a href={whatsappShare(shareUrl, 'I made a Bloom for you.')} target="_blank" rel="noreferrer">WhatsApp <ArrowUpRight size={13} aria-hidden="true"/></a><a href={telegramShare(shareUrl, 'I made a Bloom for you.')} target="_blank" rel="noreferrer">Telegram <ArrowUpRight size={13} aria-hidden="true"/></a><button type="button" onClick={() => setCardOpen(true)}><QrCode size={16} aria-hidden="true"/> Print or download card</button></div><small>For an Instagram Story, download the QR card and upload it to your Story.</small></>}
          {createdInfo.garden && <a className="bloom-outline" href={shareUrl}>View bouquet <ArrowUpRight size={15} aria-hidden="true"/></a>}
          {created.view_token && !created.bookmarked && <button type="button" className="bloom-plain" onClick={() => { setTracker(created.view_token!); setInbox(true); }}>Save to sender inbox</button>}
          {feedback && <p role="status"><Check size={14} aria-hidden="true"/> {feedback}</p>}
        </div>}
      </form>
    </div>
    <footer className="bloom-foot"><span>Bloom Beta by The Flow Labs</span><span style={{ display: 'inline-flex', gap: '1.1rem', flexWrap: 'wrap' }}><a href="mailto:hello@theflowlabs.online?subject=Bloom%20Beta%20Feedback">Send feedback</a><a href="/">Back to The Flow Labs <ArrowUpRight size={13} aria-hidden="true"/></a></span></footer>
    {cardOpen && created && createdInfo && <GiftCardModal shareUrl={shareUrl} flowerType={createdInfo.flower} recipientName={createdInfo.recipient} senderName={createdInfo.sender} expiresAt={created.expires_at} onClose={() => setCardOpen(false)}/>}
  </div>;
}
