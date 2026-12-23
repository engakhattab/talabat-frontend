import { BreakpointObserver } from '@angular/cdk/layout';
import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

/** From this width the links stand in the header; below it they are tabs at the bottom (DESIGN.md §5.4). */
const WIDE_LAYOUT_QUERY = '(min-width: 768px)';

/** Whether the shell has its wide layout now. Call it in an injection context, like `inject()`. */
export function injectWideLayout(): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(WIDE_LAYOUT_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
}
