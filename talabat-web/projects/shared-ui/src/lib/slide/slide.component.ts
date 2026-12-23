import { Component, ElementRef, booleanAttribute, computed, input, output, signal, viewChild } from '@angular/core';

/** `action` is the app's main colour; `success` is mint, for the slide that finishes the job. */
export type SlideTone = 'action' | 'success';

interface Drag {
  readonly pointerId: number;
  readonly startX: number;
  /** +1 when forward is to the right, -1 in a right-to-left page. */
  readonly forward: 1 | -1;
  /** How far the thumb can go, in pixels. */
  readonly travel: number;
}

/** The thumb counts as "at the end" a little before it, because a finger rarely stops on the last pixel. */
const CONFIRM_AT = 0.9;
/** Below this many pixels, a press that wandered is still a tap. */
const TAP_TOLERANCE = 6;
/** A mouse sends the click of a drag right after the release. A touch screen often sends none, so waiting longer would eat a tap. */
const CLICK_AFTER_DRAG_MS = 100;

/**
 * The slide (DESIGN.md §5.3): a step nobody can undo at the door. Dragging the thumb to the end confirms it. Dragging is
 * never the only way: Enter confirms too, and a tap (or Space, or a screen reader's "activate") asks once first.
 *
 * It sends `confirmed` and stays as it is; the app sets `busy` while the server answers. When a step isn't possible yet,
 * set `disabled` and let `label` say why ("Wait for the bag").
 */
@Component({
  selector: 'tal-slide',
  host: { '(document:pointerdown)': 'onPressAnywhere($event)' },
  template: `
    <button
      #track
      type="button"
      class="tal-slide"
      [class.tal-slide--success]="tone() === 'success'"
      [attr.aria-busy]="busy() ? 'true' : null"
      [disabled]="unavailable()"
      (click)="onClick($event)"
      (keydown)="onKeydown($event)"
      (blur)="asking.set(false)"
    >
      @if (!disabled()) {
        <span
          #thumb
          class="tal-slide__thumb"
          data-slide-thumb
          aria-hidden="true"
          [attr.data-resting]="drag() ? null : ''"
          [style.transform]="thumbPosition()"
          (pointerdown)="onDragStart($event)"
          (pointermove)="onDragMove($event)"
          (pointerup)="onDragEnd($event)"
          (pointercancel)="onDragCancel()"
        >
          @if (busy()) {
            <span class="tal-button__spinner"></span>
          } @else {
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="m9 5 7 7-7 7"></path>
            </svg>
          }
        </span>
      }
      <span class="tal-slide__words">
        {{ label() }}
        @if (asking()) {
          <span class="tal-slide__question">{{ question() }}</span>
        }
      </span>
    </button>
    <span class="tal-visually-hidden" role="status">{{ asking() ? question() : '' }}</span>
  `,
})
export class SlideComponent {
  readonly label = input.required<string>();
  /** What the slide asks after a tap. */
  readonly question = input('Tap again to confirm');
  readonly tone = input<SlideTone>('action');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });

  readonly confirmed = output<void>();

  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly thumb = viewChild<ElementRef<HTMLElement>>('thumb');

  protected readonly asking = signal(false);
  protected readonly drag = signal<Drag | null>(null);
  private readonly distance = signal(0);
  /** A drag ends with a click on the same button; that click isn't a tap. */
  private ignoreNextClick = false;

  protected readonly unavailable = computed(() => this.disabled() || this.busy());
  protected readonly thumbPosition = computed(() => {
    const drag = this.drag();
    return drag ? `translateX(${this.distance() * drag.forward}px)` : null;
  });

  protected onDragStart(event: PointerEvent): void {
    this.ignoreNextClick = false;
    const thumb = this.thumb()?.nativeElement;
    if (!thumb || this.unavailable() || !event.isPrimary || event.button !== 0) return;

    const trackBox = this.track().nativeElement.getBoundingClientRect();
    const thumbBox = thumb.getBoundingClientRect();
    // The thumb rests at the start of the line, so forward is the side with the room: left in a right-to-left page.
    const roomOnTheLeft = thumbBox.left - trackBox.left;
    const roomOnTheRight = trackBox.right - thumbBox.right;

    // Capture keeps the drag alive when the finger leaves the thumb.
    thumb.setPointerCapture(event.pointerId);
    this.distance.set(0);
    this.drag.set({
      pointerId: event.pointerId,
      startX: event.clientX,
      forward: roomOnTheRight >= roomOnTheLeft ? 1 : -1,
      travel: Math.abs(roomOnTheRight - roomOnTheLeft),
    });
  }

  protected onDragMove(event: PointerEvent): void {
    const drag = this.drag();
    if (!drag || drag.pointerId !== event.pointerId) return;

    const forward = (event.clientX - drag.startX) * drag.forward;
    if (Math.abs(forward) > TAP_TOLERANCE) {
      this.ignoreNextClick = true;
      this.asking.set(false);
    }
    this.distance.set(Math.min(Math.max(forward, 0), drag.travel));
  }

  protected onDragEnd(event: PointerEvent): void {
    const drag = this.drag();
    if (!drag || drag.pointerId !== event.pointerId) return;

    this.drag.set(null);
    setTimeout(() => (this.ignoreNextClick = false), CLICK_AFTER_DRAG_MS);
    if (drag.travel > 0 && this.distance() >= drag.travel * CONFIRM_AT) this.confirm();
  }

  protected onDragCancel(): void {
    this.drag.set(null);
    this.ignoreNextClick = false;
  }

  /** Takes the question back. Blur alone isn't enough: iOS Safari doesn't focus a button that is tapped. */
  protected onPressAnywhere(event: PointerEvent): void {
    if (this.asking() && !event.composedPath().includes(this.track().nativeElement)) this.asking.set(false);
  }

  protected onClick(event: MouseEvent): void {
    if (this.ignoreNextClick) {
      this.ignoreNextClick = false;
      return;
    }
    // The second half of a double tap isn't an answer: the question wasn't there to be read yet.
    if (event.detail > 1) return;

    if (this.asking()) this.confirm();
    else this.asking.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.asking.set(false);
      return;
    }
    if (event.key !== 'Enter') return;

    // Without this the browser also clicks the button, and the slide would ask about what it just did.
    event.preventDefault();
    if (!event.repeat && !this.unavailable()) this.confirm();
  }

  private confirm(): void {
    this.asking.set(false);
    this.confirmed.emit();
  }
}
