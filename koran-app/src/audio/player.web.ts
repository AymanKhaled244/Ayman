/**
 * Abspieler für die Web-Fassung, mit dem Teil der Schnittstelle von expo-audio, den die App braucht.
 *
 * Warum nicht expo-audio selbst? Dessen Web-Fassung legt für jede neue Quelle ein neues Audio-Element an. Am iPhone darf aber nur
 * klingen, was beim Antippen gestartet wurde, und die App lädt vorher noch die Wortzeiten. Hier behält jeder Abspieler sein
 * Element und wird beim ersten Antippen freigeschaltet. Außerdem meldet expo-audio die Stelle nur etwa viermal pro Sekunde, zu
 * selten für die Wortmarkierung.
 */
import { Asset } from 'expo-asset';
import { useEffect, useState } from 'react';

type Source = number | { uri: string; name?: string } | null;

export interface PlayerStatus {
  currentTime: number;
  playing: boolean;
  isLoaded: boolean;
  isBuffering: boolean;
  didJustFinish: boolean;
  error: string | null;
}

/** 0,1 s Stille */
const SILENCE = `data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACA${'gICA'.repeat(266)}gA==`;

const locked = new Set<WebPlayer>();
let listening = false;

/** Jeder Tipp schaltet alle Abspieler frei, die noch stumm wären. */
function unlockOnTap(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  const unlock = () => {
    for (const player of locked) player.unlock();
  };
  document.addEventListener('touchend', unlock, { passive: true });
  document.addEventListener('click', unlock);
}

const session = (type: 'playback'): void => {
  const s = (navigator as { audioSession?: { type: string } }).audioSession;
  if (s) s.type = type;
};

class WebPlayer {
  private readonly media = new Audio();
  private readonly listeners = new Set<(status: PlayerStatus) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private hasSource = false;
  private wantsToPlay = false;
  private unlocking = false;

  constructor(
    source: Source,
    private readonly interval: number,
    /** Kurze Töne laufen auch während der Aufnahme: Dann darf die Tonsitzung nicht umgeschaltet werden. */
    private readonly cue: boolean,
  ) {
    const { media } = this;
    media.preload = 'auto';
    media.onloadeddata = () => this.emit();
    media.onseeked = () => this.emit();
    media.onpause = () => this.emit();
    media.onplaying = () => this.emit();
    media.onended = () => {
      this.wantsToPlay = false;
      this.emit({ didJustFinish: !this.unlocking });
    };
    media.onerror = () => {
      if (this.hasSource) this.emit({ error: media.error?.message || 'Network error' });
    };
    locked.add(this);
    unlockOnTap();
    if (source !== null) this.replace(source);
  }

  unlock(): void {
    const { media } = this;
    locked.delete(this);
    // Spielt oder lädt er schon, ist er selbst im Tippen gestartet worden.
    if (this.wantsToPlay) return;
    const { src } = media;
    this.unlocking = true;
    media.muted = true;
    media.src = SILENCE;
    media
      .play()
      .catch(() => locked.add(this))
      .finally(() => {
        this.unlocking = false;
        media.muted = false;
        if (media.src !== SILENCE) return; // inzwischen klingt etwas Richtiges
        media.pause();
        if (this.hasSource && src) media.src = src;
      });
  }

  get currentTime(): number {
    return this.media.currentTime;
  }

  replace(source: Source): void {
    if (source === null) return;
    const uri = typeof source === 'number' ? Asset.fromModule(source).uri : source.uri;
    this.hasSource = true;
    this.media.muted = false;
    // Mit den Kopfzeilen für mehrere Rechenkerne lädt der Browser fremden Ton nur so. Eigene Aufnahmen spielt Safari damit nicht.
    this.media.crossOrigin = /^https?:/.test(uri) && !uri.startsWith(location.origin) ? 'anonymous' : null;
    this.media.src = uri;
    this.media.load();
  }

  play(): void {
    if (!this.cue) session('playback');
    this.wantsToPlay = true;
    this.media.muted = false;
    this.media.play().catch((error: Error) => {
      if (error.name === 'AbortError') return; // gleich danach angehalten oder andere Quelle
      this.wantsToPlay = false;
      this.emit({ error: error.message });
    });
    this.timer ??= setInterval(() => this.emit(), this.interval);
  }

  pause(): void {
    this.wantsToPlay = false;
    this.media.pause();
  }

  /** Fertig, sobald der Browser wirklich dort ist. */
  seekTo(seconds: number, _before?: number, _after?: number): Promise<void> {
    const { media } = this;
    if (Math.abs(media.currentTime - seconds) < 0.001) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        media.removeEventListener('seeked', done);
        clearTimeout(limit);
        resolve();
      };
      const limit = setTimeout(done, 4000);
      media.addEventListener('seeked', done);
      media.currentTime = seconds;
    });
  }

  setPlaybackRate(rate: number): void {
    this.media.playbackRate = rate;
    this.media.defaultPlaybackRate = rate;
  }

  addListener(_event: 'playbackStatusUpdate', listener: (status: PlayerStatus) => void): { remove(): void } {
    this.listeners.add(listener);
    return { remove: () => this.listeners.delete(listener) };
  }

  setActiveForLockScreen(active: boolean, metadata?: { title?: string; artist?: string; albumTitle?: string }, _options?: unknown): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = active && metadata ? new MediaMetadata({ title: metadata.title, artist: metadata.artist, album: metadata.albumTitle }) : null;
  }

  clearLockScreenControls(): void {
    this.setActiveForLockScreen(false);
  }

  remove(): void {
    locked.delete(this);
    this.stopTimer();
    this.listeners.clear();
    this.hasSource = false;
    this.media.pause();
    this.media.removeAttribute('src');
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private emit(extra: Partial<PlayerStatus> = {}): void {
    if (this.unlocking || this.media.src === SILENCE) return;
    const { media } = this;
    const playing = !media.paused && !media.ended && media.readyState >= 3;
    if (media.paused) this.stopTimer();
    const status: PlayerStatus = {
      currentTime: media.currentTime,
      playing,
      isLoaded: media.readyState >= 2,
      isBuffering: !media.paused && media.readyState < 3,
      didJustFinish: false,
      error: null,
      ...extra,
    };
    for (const listener of [...this.listeners]) listener(status);
  }
}

export function createAudioPlayer(source: Source): WebPlayer {
  return new WebPlayer(source, 250, true);
}

export function useAudioPlayer(source: Source, { updateInterval = 250 }: { updateInterval?: number } = {}): WebPlayer {
  const [player] = useState(() => new WebPlayer(source, updateInterval, false));
  useEffect(() => () => player.remove(), [player]);
  return player;
}
