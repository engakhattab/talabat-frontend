import { Component, booleanAttribute, computed, input, linkedSignal, numberAttribute } from '@angular/core';

/** How many of the four segments are filled. */
export type OrderRingSegments = 0 | 1 | 2 | 3 | 4;

/**
 * - `active`: the first segments are filled in the colour of the current stage.
 * - `ready`: the same, with a solid centre. Something is waiting to be collected.
 * - `ended`: it stopped early. Grey, with a cross. Pass 0 segments when nobody knows how far it got.
 * - `stuck`: there is a problem with it. The filled segments turn grey, and the next one is red and slips outwards,
 *   with "!" in the centre. At 4 segments nothing is left to wait for, so the last one takes the red.
 */
export type OrderRingState = 'active' | 'ready' | 'ended' | 'stuck';

interface FilledSegment {
  readonly index: number;
  readonly arrived: boolean;
}

/** One segment, drawn at the top; `rotate()` places the other three. The cut leans 24° backwards towards the inside. */
const CUT_LEAN_DEGREES = 24;
const OUTER_RADIUS = 53;
/** How far a stuck segment slips out, and in which direction, measured from the start of its quarter. */
const SLIP = 9;
const SLIP_DEGREES = 33;

/** The picture in the centre of a large ring, by number of filled segments (24 × 24, stroked). */
const STAGE_PICTURES = [
  { name: 'dots', path: 'M5 12h.1M12 12h.1M19 12h.1' },
  { name: 'tick', path: 'm5 12.5 4.5 4.5L19 7.5' },
  {
    name: 'flame',
    path: 'M12 21a6.5 6.5 0 0 0 6.5-6.5c0-5-4.5-6.5-5-11.5-3 2-4 5-3.5 7.5-1-.3-1.7-1.2-2-2C6.5 10 5.5 12 5.5 14.5A6.5 6.5 0 0 0 12 21z',
  },
  {
    name: 'scooter',
    path: 'M9.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM21.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM6 16.5 9.5 9H15l3 7.5M9 12.5h6.5M8 9h3',
  },
  { name: 'house', path: 'M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z' },
] as const;

/** A place `radius` away from (`centre`, `centre`), clockwise from the top. */
function point(radius: number, degrees: number, centre = 60): string {
  const radians = (degrees * Math.PI) / 180;
  return `${(centre + radius * Math.sin(radians)).toFixed(2)} ${(centre - radius * Math.cos(radians)).toFixed(2)}`;
}

function segmentPath(innerRadius: number): string {
  return (
    `M${point(OUTER_RADIUS, 0)}A${OUTER_RADIUS} ${OUTER_RADIUS} 0 0 1 ${point(OUTER_RADIUS, 90)}` +
    `L${point(innerRadius, 90 - CUT_LEAN_DEGREES)}` +
    `A${innerRadius} ${innerRadius} 0 0 0 ${point(innerRadius, -CUT_LEAN_DEGREES)}Z`
  );
}

/**
 * The order ring (DESIGN.md §5.1, board 51): a round tray cut into four slanted segments. It knows segments, never
 * orders, so each app maps its own backend status to `filled` and `state`.
 *
 * - It fills clockwise in every language. Nothing may mirror it.
 * - A word always stands beside it. Without `label` the ring is hidden from screen readers; with `label` it is an
 *   image with that name.
 * - Inside `.tal-on-night` (a dark header, `tal-strip`) it takes its night colours by itself.
 * - It moves only when `filled` grows after the first render, so an order that is opened late stands still.
 */
@Component({
  selector: 'tal-order-ring',
  template: `
    <svg
      class="tal-order-ring"
      [class.tal-order-ring--closing]="closing()"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.viewBox]="onPlate() ? '-15 -15 150 150' : '0 0 120 120'"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label()"
      [attr.aria-hidden]="label() ? null : 'true'"
      stroke-linejoin="round"
      stroke-linecap="round"
    >
      @if (cooking()) {
        <circle
          class="tal-order-ring__pulse"
          cx="60"
          cy="60"
          [attr.r]="onPlate() ? 78 : 64"
          fill="none"
          stroke="var(--tal-ring-2)"
          stroke-width="12"
        ></circle>
      }
      @if (onPlate()) {
        <circle cx="60" cy="63" r="72" fill="var(--tal-ring-edge)" opacity="0.13"></circle>
        <circle cx="60" cy="60" r="72" fill="var(--tal-ring-empty)"></circle>
        <circle cx="60" cy="60" r="66" fill="none" stroke="var(--tal-color-border)" stroke-width="1.5"></circle>
      }
      @for (index of empty(); track index) {
        <path
          data-segment="empty"
          [attr.d]="path()"
          [attr.transform]="turn(index)"
          [attr.stroke-width]="small() ? 5 : 2.6"
          fill="var(--tal-ring-empty)"
          stroke="var(--tal-ring-line)"
        ></path>
      }
      @for (segment of filledSegments(); track segment.index) {
        <g
          data-segment="filled"
          [attr.data-arrived]="segment.arrived ? '' : null"
          [attr.transform]="turn(segment.index)"
          [attr.fill]="colour()"
        >
          <path
            class="tal-order-ring__segment"
            [attr.d]="path()"
            [attr.stroke-width]="small() ? 8 : 6"
            stroke="var(--tal-ring-edge)"
          ></path>
        </g>
      }
      @if (slip(); as slip) {
        <g data-segment="stuck" [attr.transform]="slip" fill="var(--tal-ring-stuck)">
          <path [attr.d]="path()" stroke="var(--tal-ring-on-edge)" stroke-width="13"></path>
          <path [attr.d]="path()" stroke="var(--tal-ring-stuck)" stroke-width="2"></path>
        </g>
      }
      @switch (centre()) {
        @case ('solid') {
          <circle data-centre="solid" cx="60" cy="60" [attr.r]="small() ? 19 : 21.5" fill="var(--tal-ring-edge)"></circle>
          @if (!small()) {
            <path
              d="M5 8h14l1 12.5H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1"
              transform="translate(46.56 46.56) scale(1.12)"
              fill="none"
              stroke="var(--tal-ring-on-edge)"
              stroke-width="2.2"
            ></path>
          }
        }
        @case ('cross') {
          <path
            data-centre="cross"
            d="m6 6 12 12M18 6 6 18"
            transform="translate(42.96 42.96) scale(1.42)"
            fill="none"
            stroke="var(--tal-ring-edge)"
            stroke-width="2.2"
          ></path>
        }
        @case ('problem') {
          <g data-centre="problem" fill="var(--tal-ring-stuck)">
            <path d="M55 42h10l-2 20h-6z" stroke="var(--tal-ring-stuck)" stroke-width="4"></path>
            <circle cx="60" cy="74.5" r="5.5"></circle>
          </g>
        }
        @case ('picture') {
          <path
            [attr.data-centre]="picture().name"
            [attr.d]="picture().path"
            transform="translate(42.96 42.96) scale(1.42)"
            fill="none"
            stroke="var(--tal-ring-edge)"
            [attr.stroke-width]="picture().name === 'dots' ? 3.5 : 2.2"
          ></path>
        }
      }
      @if (riding()) {
        <g class="tal-order-ring__rider" opacity="0">
          <g>
            <circle cx="60" cy="113" r="17" fill="var(--tal-ring-empty)" stroke="var(--tal-ring-edge)" stroke-width="4"></circle>
            <path
              [attr.d]="scooter"
              transform="translate(48 100.5)"
              fill="none"
              stroke="var(--tal-ring-edge)"
              stroke-width="2.2"
            ></path>
          </g>
        </g>
      }
    </svg>
  `,
})
export class OrderRingComponent {
  readonly filled = input.required<OrderRingSegments>();
  readonly state = input<OrderRingState>('active');
  /** The name of the picture. Leave it out when the same word is visible beside the ring. */
  readonly label = input<string | null>(null);
  /** Width and height of the whole picture in pixels, the plate included. */
  readonly size = input(56, { transform: numberAttribute });
  /** Sets the ring on a white plate, for a coloured or patterned background. */
  readonly onPlate = input(false, { transform: booleanAttribute });

  protected readonly scooter = STAGE_PICTURES[3].path;

  /** The ring's own size: the plate takes a fifth of the picture. */
  private readonly ringSize = computed(() => (this.onPlate() ? this.size() * 0.8 : this.size()));
  protected readonly small = computed(() => this.ringSize() < 34);
  protected readonly path = computed(() => segmentPath(this.small() ? 27 : 31));

  /** Remembers how many segments were filled before the last change. On the first render nothing has moved. */
  private readonly progress = linkedSignal<number, { readonly filled: number; readonly before: number }>({
    source: this.filled,
    computation: (filled, previous) => ({ filled, before: previous?.value.filled ?? filled }),
  });
  private readonly stuckSegment = computed(() => (this.state() === 'stuck' ? Math.min(this.filled(), 3) : null));
  protected readonly slip = computed(() => {
    const index = this.stuckSegment();
    return index === null ? null : `translate(${point(SLIP, index * 90 + SLIP_DEGREES, 0)}) ${this.turn(index)}`;
  });
  protected readonly filledSegments = computed<FilledSegment[]>(() => {
    const { filled, before } = this.progress();
    const reached = Math.min(filled, this.stuckSegment() ?? filled);
    return Array.from({ length: reached }, (_, index) => ({ index, arrived: index >= before }));
  });
  protected readonly empty = computed(() =>
    [0, 1, 2, 3].filter((index) => index >= this.filled() && index !== this.stuckSegment()),
  );

  protected readonly colour = computed(() =>
    this.state() === 'ended' || this.state() === 'stuck' ? 'var(--tal-ring-ended)' : `var(--tal-ring-${this.filled()})`,
  );
  protected readonly picture = computed(() => STAGE_PICTURES[this.filled()]);
  protected readonly centre = computed(() => {
    switch (this.state()) {
      case 'ready':
        return 'solid';
      case 'ended':
        return this.ringSize() >= 30 ? 'cross' : null;
      case 'stuck':
        return this.ringSize() >= 26 ? 'problem' : null;
      default:
        return this.ringSize() >= 56 ? 'picture' : null;
    }
  });

  private readonly moved = computed(() => this.state() === 'active' && this.progress().filled > this.progress().before);
  protected readonly cooking = computed(() => this.centre() === 'picture' && this.filled() === 2);
  protected readonly riding = computed(() => this.moved() && this.centre() === 'picture' && this.filled() === 3);
  protected readonly closing = computed(() => this.moved() && this.filled() === 4);

  protected turn(index: number): string {
    return `rotate(${index * 90} 60 60)`;
  }
}
