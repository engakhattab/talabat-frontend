import { BreakpointObserver } from '@angular/cdk/layout';
import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

/** From this width the links stand in the header; below it they are tabs at the bottom (DESIGN.md §5.4). */
const WIDE_LAYOUT_QUERY = '(min-width: 768px)';
/** From this width the tray can stand beside the page as a column (specs/008, D11). */
const TRAY_COLUMN_QUERY = '(min-width: 1280px)';

/** Whether the shell has its wide layout now. Call it in an injection context, like `inject()`. */
export function injectWideLayout(): Signal<boolean> {
  return injectMatches(WIDE_LAYOUT_QUERY);
}

/** Whether there is room for the tray beside the page. */
export function injectTrayColumnRoom(): Signal<boolean> {
  return injectMatches(TRAY_COLUMN_QUERY);
}

function injectMatches(query: string): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(query)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
}
