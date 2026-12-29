import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';

/** One note: when it starts after the sound does, how long it lasts, both in seconds, and its pitch in Hz. */
interface Note {
  readonly after: number;
  readonly lasts: number;
  readonly pitch: number;
}

/** Every sound of the app, made in the browser from plain tones (specs/009 D20, D31). */
const SOUNDS = {
  /** Two strokes of a bell, twice, high enough to cut through the noise of a kitchen. */
  bell: [
    { after: 0, lasts: 0.35, pitch: 1175 },
    { after: 0.18, lasts: 0.5, pitch: 880 },
    { after: 0.75, lasts: 0.35, pitch: 1175 },
    { after: 0.93, lasts: 0.7, pitch: 880 },
  ],
  lost: [{ after: 0, lasts: 1.2, pitch: 220 }],
  back: [{ after: 0, lasts: 0.8, pitch: 784 }],
} as const satisfies Record<string, readonly Note[]>;

const LOUDNESS = 0.8;
/** An exponential fade can't reach zero. */
const SILENCE = 0.0001;

/**
 * The speaker of the device. A browser blocks it until the person touches the page, so it asks again on every touch
 * until it is allowed. A phone call can take it away later, and then the next touch brings it back.
 */
@Injectable({ providedIn: 'root' })
export class Speaker {
  private readonly document = inject(DOCUMENT);
  private readonly context = createContext(this.document.defaultView);
  private readonly allowed = signal(this.context?.state === 'running');

  /** The browser lets the app play. */
  readonly ready = this.allowed.asReadonly();

  constructor() {
    const context = this.context;
    if (!context) return;
    const onStateChange = (): void => this.allowed.set(context.state === 'running');
    const onTouch = (): void => this.wake();
    context.addEventListener('statechange', onStateChange);
    this.document.addEventListener('click', onTouch, { capture: true });
    this.document.addEventListener('keydown', onTouch, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      context.removeEventListener('statechange', onStateChange);
      this.document.removeEventListener('click', onTouch, { capture: true });
      this.document.removeEventListener('keydown', onTouch, { capture: true });
      void context.close().catch(() => undefined);
    });
    // A browser that trusts this app needs no touch.
    this.wake();
  }

  /** Plays now or never: a blocked browser would keep the notes and play them all at once later. */
  play(sound: keyof typeof SOUNDS): void {
    const context = this.context;
    if (context?.state !== 'running') return;
    for (const note of SOUNDS[sound]) playNote(context, note);
  }

  private wake(): void {
    if (this.context && this.context.state !== 'running') void this.context.resume().catch(() => undefined);
  }
}

function createContext(window: (Window & typeof globalThis) | null): AudioContext | null {
  try {
    return window?.AudioContext ? new window.AudioContext() : null;
  } catch {
    return null;
  }
}

function playNote(context: AudioContext, note: Note): void {
  const start = context.currentTime + note.after;
  const end = start + note.lasts;
  const volume = context.createGain();
  volume.gain.setValueAtTime(LOUDNESS, start);
  volume.gain.exponentialRampToValueAtTime(SILENCE, end);
  volume.connect(context.destination);

  const tone = context.createOscillator();
  tone.type = 'triangle';
  tone.frequency.value = note.pitch;
  tone.connect(volume);
  tone.start(start);
  tone.stop(end);
}
