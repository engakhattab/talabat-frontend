import { UrlMatchResult, UrlSegment } from '@angular/router';

/**
 * `/menu`, `/menu/new` and `/menu/:dish` (specs/009 D10). They are one route, so the list keeps its place, its scroll and
 * its undo while a dish opens beside it.
 */
export function menuAddress(segments: UrlSegment[]): UrlMatchResult | null {
  const [menu, dish, ...rest] = segments;
  if (menu?.path !== 'menu' || rest.length > 0) return null;
  if (!dish) return { consumed: segments };
  return /^(new|[1-9]\d*)$/.test(dish.path) ? { consumed: segments, posParams: { dish } } : null;
}
