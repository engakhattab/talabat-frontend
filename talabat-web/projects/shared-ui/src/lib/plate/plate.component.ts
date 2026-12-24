import { Component, booleanAttribute, computed, input, numberAttribute } from '@angular/core';

/**
 * The kitchen plate (DESIGN.md §5.2): a whole plate with a dish on it means open, an empty one with a bar means closed.
 * It is never cut, so nobody reads it as an order ring. The words are required ("Open till 11:00 PM", "Closed for
 * now"). They stand beside the plate; with `labelHidden`, for a plate whose words are elsewhere, they become its name.
 */
@Component({
  selector: 'tal-plate',
  template: `
    <span class="tal-plate">
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 120 120"
        [attr.role]="labelHidden() ? 'img' : null"
        [attr.aria-label]="labelHidden() ? label() : null"
        [attr.aria-hidden]="labelHidden() ? null : 'true'"
      >
        <circle
          cx="60"
          cy="60"
          r="51"
          [attr.fill]="open() ? 'var(--tal-ring-empty)' : 'none'"
          [attr.stroke]="open() ? 'var(--tal-ring-edge)' : 'var(--tal-color-plate-off)'"
          [attr.stroke-width]="small() ? 13 : 10"
        ></circle>
        @if (open()) {
          <circle data-plate="dish" cx="60" cy="60" [attr.r]="small() ? 31 : 34" fill="var(--tal-color-dish)"></circle>
        } @else {
          <path
            data-plate="bar"
            d="M40 60h40"
            stroke="var(--tal-color-plate-off)"
            stroke-linecap="round"
            [attr.stroke-width]="small() ? 14 : 11"
          ></path>
        }
      </svg>
      @if (!labelHidden()) {
        <span>{{ label() }}</span>
      }
    </span>
  `,
})
export class PlateComponent {
  readonly open = input.required({ transform: booleanAttribute });
  readonly label = input.required<string>();
  readonly labelHidden = input(false, { transform: booleanAttribute });
  /** Width and height of the plate in pixels. */
  readonly size = input(20, { transform: numberAttribute });

  protected readonly small = computed(() => this.size() < 34);
}
