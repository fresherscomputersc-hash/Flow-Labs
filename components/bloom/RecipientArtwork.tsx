'use client';

import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import AsciiBloomCanvas from './AsciiBloomCanvas';
import ClassicBloomCanvas from './ClassicBloomCanvas';
import BotanicalBloomCanvas from './BotanicalBloomCanvas';
import { BotanicalStill } from './botanical-still';
import { recipientMedia } from './RecipientLetter';
import { FLOWERS, isClassicStyle, normalizeToAsciiMode, type BloomShareRecord } from '@/lib/bloom-data';
import styles from './RecipientStationery.module.css';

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
  const classic = isClassicStyle(record.animation_style);
  const portrait = record.animation_style === 'ascii_portrait';
  const photo = portrait ? recipientMedia(record.photo_url, preview) : undefined;
  const legacy = opened && !still && record.animation_style !== 'botanical' && (!portrait || Boolean(photo));
  const animatedProps = { progress, isPlaying: playing, onProgressChange: onProgress };
  const flower = FLOWERS[record.flower_type]?.name ?? 'Flower';
  return (
    <figure className={styles.illustration}>
      <div className={styles.artShell}>
        <div className={`${styles.artwork} ${legacy ? classic ? styles.legacyClassic : styles.legacyAscii : ''}`} role="img" aria-label={opened ? `${flower} artwork` : `A ${flower.toLowerCase()} bud`}>
          {legacy ? classic ? (
            <ClassicBloomCanvas messageType={record.message_type} {...animatedProps} />
          ) : (
            <AsciiBloomCanvas
              mode={normalizeToAsciiMode(record.animation_style)}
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
              theme={record.theme ?? 'default'}
              progress={opened ? progress : .28}
              isPlaying={opened && playing}
              onProgressChange={onProgress}
            />
          )}
        </div>
        <figcaption className={styles.artCaption}>
          <span>{flower}</span>
          <span>{!opened ? 'Sealed for you' : still ? 'Still illustration' : playing ? 'Opening' : progress >= 1 ? 'In bloom' : 'Paused'}</span>
        </figcaption>
      </div>
      {opened && !still && (
        <div className={styles.artActions} aria-label="Artwork controls" role="group">
          <button type="button" className={styles.secondary} onClick={onPlayback}>
            {playing ? <Pause size={16} aria-hidden="true" /> : progress >= 1 ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {playing ? 'Pause animation' : progress >= 1 ? 'Replay animation' : 'Play animation'}
          </button>
          <button type="button" className={styles.secondary} onClick={onStill}>
            <SkipForward size={16} aria-hidden="true" /> View still flower
          </button>
        </div>
      )}
    </figure>
  );
}
