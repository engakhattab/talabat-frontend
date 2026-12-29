import { DOCUMENT, DestroyRef, inject } from '@angular/core';

/**
 * Asks the browser to keep the screen on while the owner of this injection context lives and its tab is visible
 * (specs/009 D14). It is only a wish: a browser may not know it, or refuse it when the battery is low, and nothing else
 * depends on it. The browser drops the lock of a hidden tab by itself, so it is asked again when the tab is back.
 */
export function keepScreenOn(): void {
  const document = inject(DOCUMENT);
  const locks: WakeLock | undefined = document.defaultView?.navigator.wakeLock;
  if (!locks) return;

  let lock: WakeLockSentinel | null = null;
  let destroyed = false;

  const release = (held: WakeLockSentinel | null): void => {
    void held?.release().catch(() => undefined);
  };

  const ask = async (): Promise<void> => {
    if (document.visibilityState !== 'visible') return;
    try {
      const granted = await locks.request('screen');
      if (destroyed) release(granted);
      else {
        release(lock);
        lock = granted;
      }
    } catch {
      // The screen may turn off, as it would without this.
    }
  };
  const onVisibilityChange = (): void => void ask();

  document.addEventListener('visibilitychange', onVisibilityChange);
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    release(lock);
  });
  void ask();
}
