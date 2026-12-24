import { formatClockTime } from './clock-time';
import { formatStageTime } from './stage-time';
import { CountPipe } from './count.pipe';
import { formatDateTime } from './date-time-format';
import { MoneyPipe } from './money.pipe';

describe('shared display utilities', () => {
  it('formats a monetary value without inventing a missing currency', () => {
    expect(new MoneyPipe().transform({ amount: 42.5 })).toBe('42.5');
    expect(new MoneyPipe().transform({ amount: 42.5, currency: 'EGP' })).toContain('42.50');
  });

  it('shows piastres only when there are some (DESIGN.md §3.1)', () => {
    const egp = (amount: number): string =>
      new MoneyPipe().transform({ amount, currency: 'EGP' }).replace(/\u00a0/g, ' ');

    expect(egp(95)).toBe('EGP 95');
    expect(egp(95.5)).toBe('EGP 95.50');
    expect(egp(0)).toBe('EGP 0');
    expect(egp(1250.05)).toBe('EGP 1,250.05');
  });

  it('writes a clock time with AM or PM, as it stands on the wall', () => {
    expect(formatClockTime('10:00:00')).toBe('10:00 AM');
    expect(formatClockTime('00:30:00')).toBe('12:30 AM');
    expect(formatClockTime('12:00:00')).toBe('12:00 PM');
    expect(formatClockTime('23:00:00')).toBe('11:00 PM');
    expect(formatClockTime('23:59:59.9999999')).toBe('11:59 PM');
  });

  it('writes the time of a stage without AM or PM, in the zone of the reader', () => {
    expect(formatStageTime(new Date(2026, 11, 23, 20, 14).toISOString())).toBe('8:14');
    expect(formatStageTime(new Date(2026, 11, 23, 0, 5).toISOString())).toBe('12:05');
    expect(formatStageTime(null)).toBeNull();
    expect(formatStageTime('soon')).toBeNull();
  });

  it('has no answer for a text that is not a clock time', () => {
    for (const text of ['', 'soon', '25:00:00', '10:75:00', '2026-12-24T10:00:00Z', null, undefined]) {
      expect(formatClockTime(text)).toBeNull();
    }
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
