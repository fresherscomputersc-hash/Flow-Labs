'use client';

import { useEffect, useRef, useState } from 'react';
import { Music2, Volume2 } from 'lucide-react';
import { BloomAudioEngine } from '@/lib/bloom-audio';
import { LANG_TO_BCP47, MESSAGE_PRESETS, type BloomShareRecord } from '@/lib/bloom-data';
import { RecipientMediaRefresh } from './RecipientMediaRefresh';
import CrispPhotoReveal from './CrispPhotoReveal';
import styles from './RecipientStationery.module.css';

const languageTags = {
  ...LANG_TO_BCP47, Italian: 'it-IT', Portuguese: 'pt-BR', Mandarin: 'zh-CN', Thai: 'th-TH',
  Vietnamese: 'vi-VN', Turkish: 'tr-TR', Greek: 'el-GR', Dutch: 'nl-NL', Swedish: 'sv-SE',
  Polish: 'pl-PL', Marathi: 'mr-IN', Gujarati: 'gu-IN', Kannada: 'kn-IN', Malayalam: 'ml-IN',
  Punjabi: 'pa-IN', Indonesian: 'id-ID', Tagalog: 'fil-PH', Swahili: 'sw-KE',
} as Record<string, string>;

type LetterRecord = BloomShareRecord;

export function recipientMedia(url: string | null | undefined, preview = false) {
  if (!url) return undefined;
  if (preview && !/^(data:(image|audio|video)\/|blob:)/i.test(url)) return undefined;
  return url;
}

function senderLanguage(value?: string | null) {
  const named = Object.keys(languageTags).find((name) => name.toLowerCase() === value?.toLowerCase());
  if (named) return { name: named, tag: languageTags[named] };
  try {
    const [tag] = Intl.getCanonicalLocales(value || 'en');
    const locale = new Intl.Locale(tag);
    const name = Object.keys(languageTags).find((item) => languageTags[item].split('-')[0] === locale.language)
      ?? new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag;
    return { name, tag };
  } catch {
    return { name: 'English', tag: 'en' };
  }
}

export function RecipientLetter({ record, preview = false, reloadMedia, Heading = 'h2' }: { record: LetterRecord; preview?: boolean; reloadMedia?: () => Promise<void>; Heading?: 'h2' | 'h3' }) {
  const preset = MESSAGE_PRESETS[record.message_type] ?? MESSAGE_PRESETS.love;
  const fromSender = senderLanguage(record.message_language);
  const hasSenderLanguage = Boolean(record.message_phrase?.trim() || preset.phrases.some((item) => item.lang === fromSender.name));
  const chosen = hasSenderLanguage ? fromSender : senderLanguage(preset.phrases[0].lang);
  const [language, setLanguage] = useState(chosen.name);
  const alternate = preset.phrases.find((item) => item.lang === language);
  const isChosen = language === chosen.name;
  const phrase = alternate ?? preset.phrases[0];
  const displayLanguage = isChosen ? chosen.name : phrase.lang;
  const langTag = isChosen ? chosen.tag : languageTags[phrase.lang] ?? 'en';
  const phraseText = isChosen ? record.message_phrase?.trim() || phrase.text : phrase.text;
  const hasAudio = Boolean(record.voice_note_url || record.audio_url || record.audio_preset);
  const first = recipientMedia(record.photo_url, preview);
  const second = recipientMedia(record.photo_url_2, preview);
  const voice = recipientMedia(record.voice_note_url, preview);
  const music = recipientMedia(record.audio_url, preview);
  const [musicOn, setMusicOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const [audioError, setAudioError] = useState('');
  const musicRef = useRef<HTMLAudioElement>(null);
  const voiceRef = useRef<HTMLAudioElement>(null);
  const engine = useRef<BloomAudioEngine | null>(null);
  const activeSpeech = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => () => {
    engine.current?.stop();
    if (activeSpeech.current) window.speechSynthesis?.cancel();
    activeSpeech.current = null;
  }, []);

  function pauseMusic() {
    engine.current?.stop();
    setMusicOn(false);
    musicRef.current?.pause();
  }

  function stopSpeech() {
    if (activeSpeech.current) window.speechSynthesis?.cancel();
    activeSpeech.current = null;
    setSpeaking(false);
  }

  function speak() {
    if (speaking) {
      stopSpeech();
      return;
    }
    setSpeechError('');
    const speech = window.speechSynthesis;
    const locale = new Intl.Locale(langTag).maximize();
    const candidates = speech?.getVoices().filter((voice) => {
      if (!voice.localService) return false;
      try {
        const voiceLocale = new Intl.Locale(voice.lang.replaceAll('_', '-')).maximize();
        return voiceLocale.language === locale.language && voiceLocale.script === locale.script;
      } catch {
        return false;
      }
    });
    const preferred = candidates?.find((voice) => voice.lang.toLowerCase() === langTag.toLowerCase()) ?? candidates?.[0];
    if (!speech || !preferred) {
      setSpeechError(`A ${displayLanguage} voice isn’t installed on this device. You can still read the phrase above.`);
      return;
    }
    pauseMusic();
    voiceRef.current?.pause();
    const utterance = new SpeechSynthesisUtterance(phraseText);
    utterance.lang = langTag;
    utterance.voice = preferred;
    const speechFinished = () => {
      if (activeSpeech.current !== utterance) return false;
      activeSpeech.current = null;
      setSpeaking(false);
      return true;
    };
    utterance.onend = speechFinished;
    utterance.onerror = (event) => {
      if (speechFinished() && event.error !== 'canceled' && event.error !== 'interrupted') setSpeechError('This device couldn’t play the phrase. You can still read it above.');
    };
    activeSpeech.current = utterance;
    setSpeaking(true);
    speech.speak(utterance);
  }

  function toggleMusic() {
    if (musicOn) {
      pauseMusic();
      return;
    }
    if (!record.audio_preset) return;
    if (!window.AudioContext && !('webkitAudioContext' in window)) {
      setAudioError('Background music isn’t supported on this device.');
      return;
    }
    stopSpeech();
    voiceRef.current?.pause();
    try {
      engine.current ??= new BloomAudioEngine();
      engine.current.startPreset(record.audio_preset);
      setMusicOn(true);
    } catch {
      setAudioError('Couldn’t start background music. Try again or continue without it.');
    }
  }

  return (
    <div>
      <section className={styles.letter}>
        <Heading className={styles.subheading}>Your note</Heading>
        {record.custom_note?.trim() && <p className={styles.noteText} dir="auto">{record.custom_note}</p>}
        <p className={styles.noteText} lang={langTag} dir="auto" aria-live="polite">{phraseText}</p>
        <p className={styles.copy}>{displayLanguage}{displayLanguage !== 'English' && alternate && phraseText === alternate.text ? ` · ${alternate.english}` : ''}</p>
        {record.sender_name && <p className={styles.from} dir="auto">From {record.sender_name}</p>}
        <button type="button" className={styles.secondary} onClick={speak} aria-pressed={speaking}>
          <Volume2 size={17} aria-hidden="true" /> {speaking ? 'Stop phrase' : `Listen in ${displayLanguage}`}
        </button>
        {speechError && <p className={styles.error} role="status">{speechError}</p>}
        <details>
          <summary className={styles.summary}>Read in another language</summary>
          <label className={styles.field}>
            Phrase language
            <select className={styles.input} value={language} onChange={(event) => { stopSpeech(); setSpeechError(''); setLanguage(event.target.value); }}>
              {!preset.phrases.some((item) => item.lang === chosen.name) && <option value={chosen.name}>{chosen.name}</option>}
              {preset.phrases.map((item) => <option key={item.lang} value={item.lang}>{item.lang}</option>)}
            </select>
          </label>
        </details>
      </section>
      {hasAudio && (voice || music || record.audio_preset) && (
        <section className={`${styles.section} ${styles.form}`}>
          <Heading className={styles.subheading}>Sound</Heading>
          {voice && (
            <div className={styles.field}>
              <span>Voice note{record.sender_name ? ` from ${record.sender_name}` : ''}</span>
              <audio ref={voiceRef} className={styles.audio} controls preload="none" src={voice} aria-label="Voice note" onPlay={() => { pauseMusic(); stopSpeech(); }} onError={() => setAudioError('The voice note couldn’t be loaded. You can still read the note above.')} />
            </div>
          )}
          {music ? (
            <div className={styles.field}>
              <span>Background music</span>
              <audio ref={musicRef} className={styles.audio} controls loop preload="none" src={music} aria-label="Background music" onPlay={() => { voiceRef.current?.pause(); stopSpeech(); }} onError={() => setAudioError('The background music couldn’t be loaded.')} />
            </div>
          ) : record.audio_preset && !record.audio_url && (
            <button type="button" className={styles.secondary} onClick={toggleMusic} aria-pressed={musicOn}>
              <Music2 size={17} aria-hidden="true" /> {musicOn ? 'Stop background music' : 'Play background music'}
            </button>
          )}
          {audioError && <p className={styles.error} role="status">{audioError}</p>}
        </section>
      )}
      {(first || second) && (
        <section className={styles.section}>
          <Heading className={styles.subheading}>
            {record.photo_subject === 'eye' ? 'Close-up print' : 'Stylized print'}
          </Heading>
          <div
            className={styles.photo}
            style={{ aspectRatio: record.photo_subject === 'eye' ? '2.8 / 1' : '4 / 5', background: '#0e0b0d' }}
          >
            <CrispPhotoReveal
              photoUrl={first ?? second!}
              subject={record.photo_subject ?? 'portrait'}
              pixelStyle={record.pixel_style ?? (record.photo_subject === 'eye' ? 'braille' : 'halftone')}
              progress={1}
              compact
            />
          </div>
          {second && first && (
            <div
              className={styles.photo}
              style={{ marginTop: '.75rem', aspectRatio: '4 / 5', background: '#0e0b0d' }}
            >
              <CrispPhotoReveal
                photoUrl={second}
                subject="portrait"
                pixelStyle={record.pixel_style ?? 'halftone'}
                progress={1}
                compact
              />
            </div>
          )}
        </section>
      )}
      {!preview && reloadMedia && <RecipientMediaRefresh record={record} reload={reloadMedia} />}
    </div>
  );
}
