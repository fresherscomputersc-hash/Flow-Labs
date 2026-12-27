'use client';

import { useState } from 'react';
import { Eye, Flower2, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import AsciiBloomCanvas from './AsciiBloomCanvas';
import ClassicBloomCanvas from './ClassicBloomCanvas';
import BotanicalBloomCanvas from './BotanicalBloomCanvas';
import MessageFlowerCanvas from './MessageFlowerCanvas';
import CrispPhotoReveal from './CrispPhotoReveal';
import { BotanicalStill } from './botanical-still';
import { recipientMedia } from './RecipientLetter';
import { FLOWERS, isClassicStyle, normalizeToAsciiMode, type BloomShareRecord } from '@/lib/bloom-data';
import styles from './RecipientStationery.module.css';

const PHOTO_REVEAL_AT = 0.74;

export default function RecipientArtwork({
  record, preview = false, opened, still, playing, progress, onProgress, onPlayback, onStill,
}: {
  record: BloomShareRecord;
  preview?: boolean;
  opened: boolean;
  still: boolean;
  playing: boolean;
  progress: number;
  onProgress: (value: number) => void;
  onPlayback: () => void;
  onStill: () => void;
}) {
  const [viewMode, setViewMode] = useState<'auto' | 'flower' | 'photo'>('auto');
  const style = record.animation_style;
  const arrangement = record.arrangement ?? 'single';
  const subject = record.photo_subject ?? 'portrait';
  const pixelStyle = record.pixel_style ?? (subject === 'eye' ? 'braille' : 'halftone');
  const classic = isClassicStyle(style);
  const portrait = style === 'ascii_portrait';
  const typographic = style === 'typographic';
  const photo = recipientMedia(record.photo_url, preview);
  const hasPhoto = Boolean(photo);

  const showPhotoAtEnd = opened && hasPhoto && (
    portrait
    || viewMode === 'photo'
    || (viewMode === 'auto' && progress >= PHOTO_REVEAL_AT)
  );
  const photoProgress = portrait
    ? Math.min(1, progress / 0.85)
    : viewMode === 'photo'
      ? 1
      : Math.min(1, Math.max(0, (progress - PHOTO_REVEAL_AT) / Math.max(0.05, 1 - PHOTO_REVEAL_AT)));

  const legacyAscii = opened && !still && !showPhotoAtEnd && (style === 'ascii_letter' || style === 'ascii_heart' || style === 'constellation');
  const animatedProps = { progress, isPlaying: playing, onProgressChange: onProgress };
  const flower = FLOWERS[record.flower_type]?.name ?? 'Flower';
  const flowerLabel = `${flower}${arrangement === 'bouquet' ? ' bouquet' : ''}`;

  return (
    <figure className={styles.illustration}>
      <div className={styles.artShell}>
        <div
          className={`${styles.artwork} ${legacyAscii ? styles.legacyAscii : classic && opened && !still && !showPhotoAtEnd ? styles.legacyClassic : ''}`}
          role="img"
          aria-label={
            !opened
              ? `A ${flowerLabel.toLowerCase()} bud`
              : showPhotoAtEnd
                ? subject === 'eye' ? 'Close-up eye print' : 'Photo print'
                : `${flowerLabel} artwork`
          }
        >
          {showPhotoAtEnd && photo ? (
            <CrispPhotoReveal
              photoUrl={photo}
              subject={subject}
              pixelStyle={pixelStyle}
              progress={photoProgress}
            />
          ) : opened && !still && classic ? (
            <ClassicBloomCanvas messageType={record.message_type} {...animatedProps} />
          ) : opened && !still && typographic ? (
            <MessageFlowerCanvas
              flowerType={record.flower_type}
              arrangement={arrangement}
              messageType={record.message_type}
              theme={record.theme ?? 'default'}
              customPhrase={record.message_phrase}
              customLanguage={record.message_language}
              {...animatedProps}
            />
          ) : legacyAscii ? (
            <AsciiBloomCanvas
              mode={normalizeToAsciiMode(style)}
              messageType={record.message_type}
              theme={record.theme ?? 'default'}
              photoUrl={photo}
              {...animatedProps}
            />
          ) : still ? (
            <BotanicalStill flowerType={record.flower_type} isOpen={opened} />
          ) : (
            <BotanicalBloomCanvas
              flowerType={record.flower_type}
              arrangement={arrangement}
              theme={record.theme ?? 'default'}
              progress={opened ? progress : 0.28}
              isPlaying={opened && playing}
              interactive={opened}
              onProgressChange={onProgress}
            />
          )}
        </div>
        <figcaption className={styles.artCaption}>
          <span>{showPhotoAtEnd ? (subject === 'eye' ? 'Eye print' : 'Pixel print') : flowerLabel}</span>
          <span>{!opened ? 'Sealed for you' : still ? 'Still illustration' : showPhotoAtEnd ? 'End of bloom' : playing ? 'Opening' : progress >= 0.72 ? 'In bloom' : 'Paused'}</span>
        </figcaption>
      </div>
      {opened && !still && (
        <div className={styles.artActions} aria-label="Artwork controls" role="group">
          <button type="button" className={styles.secondary} onClick={() => { setViewMode('auto'); onPlayback(); }}>
            {playing ? <Pause size={16} aria-hidden="true" /> : progress >= 1 ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {playing ? 'Pause animation' : progress >= 1 ? 'Replay animation' : 'Play animation'}
          </button>
          {hasPhoto && !portrait && (
            <button
              type="button"
              className={styles.secondary}
              aria-pressed={showPhotoAtEnd}
              onClick={() => setViewMode(showPhotoAtEnd ? 'flower' : 'photo')}
            >
              {showPhotoAtEnd ? <Flower2 size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              {showPhotoAtEnd ? 'Back to flower' : subject === 'eye' ? 'View eye print' : 'View pixel print'}
            </button>
          )}
          <button type="button" className={styles.secondary} onClick={onStill}>
            <SkipForward size={16} aria-hidden="true" /> View still flower
          </button>
        </div>
      )}
    </figure>
  );
}
