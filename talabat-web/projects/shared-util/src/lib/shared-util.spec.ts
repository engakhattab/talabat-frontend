import { CountPipe } from './count.pipe';
import { formatDateTime } from './date-time-format';
import { MoneyPipe } from './money.pipe';

describe('shared display utilities', () => {
  it('formats a monetary value without inventing a missing currency', () => {
    expect(new MoneyPipe().transform({ amount: 42.5 })).toBe('42.5');
    expect(new MoneyPipe().transform({ amount: 42.5, currency: 'EGP' })).toContain('42.50');
  });

  it('uses a safe placeholder for invalid date-time values', () => {
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDateTime(null)).toBe('—');
  });

  it('reads a count in singular for one and plural otherwise', () => {
    const pipe = new CountPipe();
    expect(pipe.transform(1, 'item')).toBe('1 item');
    expect(pipe.transform(2, 'item')).toBe('2 items');
    expect(pipe.transform(0, 'item')).toBe('0 items');
    expect(pipe.transform(3, 'box', 'boxes')).toBe('3 boxes');
  });
});
