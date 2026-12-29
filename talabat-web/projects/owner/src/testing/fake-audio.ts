/** One sound as a person hears it: when it started, in seconds after the clock of the test, and its notes in Hz. */
interface HeardSound {
  readonly at: number;
  readonly notes: readonly number[];
}

/**
 * The sound of the browser, which the test browser doesn't have. It starts blocked or allowed, and a blocked one is let
 * go by `resume()` only after the person did something, as real browsers do.
 */
export function installFakeAudio(options: { readonly blocked: boolean }) {
  const startedAt = Date.now();
  const notes: { readonly at: number; readonly pitch: number }[] = [];
  let touched = !options.blocked;
  const touch = (): void => {
    touched = true;
  };
  document.addEventListener('click', touch, { capture: true, once: true });

  class FakeAudioContext extends EventTarget {
    state: AudioContextState = touched ? 'running' : 'suspended';
    readonly currentTime = 0;
    readonly destination = {};

    resume(): Promise<void> {
      // A blocked browser never answers.
      if (!touched) return new Promise(() => undefined);
      if (this.state !== 'running') {
        this.state = 'running';
        this.dispatchEvent(new Event('statechange'));
      }
      return Promise.resolve();
    }

    createGain() {
      return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    }

    createOscillator() {
      const frequency = { value: 0 };
      return {
        type: 'sine',
        frequency,
        connect: vi.fn(),
        start: () => notes.push({ at: (Date.now() - startedAt) / 1000, pitch: frequency.value }),
        stop: vi.fn(),
      };
    }

    close(): Promise<void> {
      return Promise.resolve();
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);

  const heard = (): HeardSound[] =>
    [...new Set(notes.map(({ at }) => at))].map((at) => ({
      at,
      notes: notes.filter((note) => note.at === at).map(({ pitch }) => pitch),
    }));
  const single = (matches: (pitch: number) => boolean) => (): number[] =>
    heard()
      .filter(({ notes: [pitch, ...more] }) => pitch !== undefined && more.length === 0 && matches(pitch))
      .map(({ at }) => Math.round(at));

  return {
    /** When the bell of the orders rang, in whole seconds. It has several notes, the tones of the connection one. */
    rings: () => heard().filter((sound) => sound.notes.length > 1).map(({ at }) => Math.round(at)),
    lowTones: single((pitch) => pitch < 400),
    highTones: single((pitch) => pitch >= 400),
  };
}
