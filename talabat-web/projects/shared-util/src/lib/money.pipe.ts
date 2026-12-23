import { Pipe, PipeTransform } from '@angular/core';

export interface MonetaryValue {
  readonly amount: number;
  readonly currency?: string | null;
}

/** "EGP 95", and "EGP 95.50" when there are piastres (DESIGN.md §3.1). It only formats what the API sent. */
@Pipe({ name: 'talMoney' })
export class MoneyPipe implements PipeTransform {
  transform(value: MonetaryValue | null | undefined, locale = 'en-US'): string {
    if (!value || !Number.isFinite(value.amount)) return '—';

    if (!value.currency) {
      return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      }).format(value.amount);
    }

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: value.currency,
        // Either both digits or none: "EGP 95.5" is not a price.
        minimumFractionDigits: Number.isInteger(value.amount) ? 0 : 2,
        maximumFractionDigits: 2,
      }).format(value.amount);
    } catch {
      return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      }).format(value.amount);
    }
  }
}
