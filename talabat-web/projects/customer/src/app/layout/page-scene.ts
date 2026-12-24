import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

/**
 * A page that is drawn from edge to edge: the market with its night sky, a kitchen with its photo, and the tray and one
 * order, which have their own top row on a phone.
 */
export type PageScene = 'market' | 'kitchen' | 'tray' | 'order';

/** The scene of the page on the screen, or `null` for a plain page. A route sets it as `data: { scene }`. */
export function injectPageScene(): Signal<PageScene | null> {
  const router = inject(Router);
  const current = (): PageScene | null => sceneOf(router.routerState.snapshot.root);

  return toSignal(
    router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(current),
    ),
    { initialValue: current() },
  );
}

function sceneOf(root: ActivatedRouteSnapshot): PageScene | null {
  let route = root;
  while (route.firstChild) route = route.firstChild;
  const scene: unknown = route.data['scene'];
  return scene === 'market' || scene === 'kitchen' || scene === 'tray' || scene === 'order' ? scene : null;
}
