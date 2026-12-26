import { eventTiming, formatAmount, formatMoney, formatPeriod, moroccoToday, weekSchedule } from './catalog-format';

const nbsp = (text: string | null) => text?.replace(/\s/g, ' ');

describe('catalog formatting', () => {
  it('formats amounts in MAD with cents only when needed', () => {
    expect(nbsp(formatAmount(1200))).toBe('1 200 MAD');
    expect(nbsp(formatAmount(99.5))).toBe('99,50 MAD');
    // Amounts already in another currency (computed by the server): formatted only, never converted.
    expect(nbsp(formatMoney(1000, 'EUR'))).toBe('1 000 EUR');
    expect(nbsp(formatMoney(81.52, 'EUR'))).toBe('81,52 EUR');
    expect(formatMoney(null, 'USD')).toBeNull();
    expect(formatAmount(null)).toBeNull();
  });

  it('gives the calendar day in Morocco', () => {
    // 23:30 UTC on Dec 31 is already Jan 1 in Casablanca (UTC+1).
    expect(moroccoToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });

  it('formats event periods', () => {
    expect(formatPeriod('2027-06-20', '2027-06-20')).toBe('le 20 juin 2027');
    expect(formatPeriod('2027-06-20', '2027-06-23')).toBe('du 20 juin au 23 juin 2027');
    expect(formatPeriod('2027-12-30', '2028-01-02')).toBe('du 30 décembre 2027 au 2 janvier 2028');
  });

  it('places an event before, during or after today', () => {
    expect(eventTiming('2027-06-20', '2027-06-23', '2027-06-19')).toBe('upcoming');
    expect(eventTiming('2027-06-20', '2027-06-23', '2027-06-23')).toBe('ongoing');
    expect(eventTiming('2027-06-20', '2027-06-23', '2027-06-24')).toBe('past');
  });

  it('builds the weekly opening hours, Monday first, slots in order', () => {
    const week = weekSchedule([
      { dayOfWeek: 'MONDAY', opensAt: '19:00:00', closesAt: '01:00:00' },
      { dayOfWeek: 'MONDAY', opensAt: '12:00:00', closesAt: '15:00:00' },
    ]);
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual({ day: 'MONDAY', label: 'Lundi', slots: ['12 h – 15 h', '19 h – 1 h'] });
    expect(week[6].slots).toEqual([]);
  });
});
