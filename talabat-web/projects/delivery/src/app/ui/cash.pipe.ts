import { Pipe, PipeTransform } from '@angular/core';
import { MoneyPipe } from '@talabat/shared-util';

/** The Delivery contract sends `orderTotal` as a bare number. This is the one place that adds the currency. */
const CURRENCY = 'EGP';

/**
 * The cash to collect: "EGP 465", or "EGP 95.50" with piastres. `'number'` leaves the currency out, for the door
 * screen, which writes "Egyptian pounds" below the number. It only formats what the API sent.
 */
@Pipe({ name: 'talCash' })
export class CashPipe implements PipeTransform {
  private readonly money = new MoneyPipe();

  transform(amount: number, form: 'full' | 'number' = 'full'): string {
    const full = this.money.transform({ amount, currency: CURRENCY });
    return form === 'full' ? full : full.replace(CURRENCY, '').trim();
  }
}
