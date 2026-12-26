import { greeting, greetingPeriod } from './greeting';

/** Instant at a given Morocco local time (Africa/Casablanca is UTC+1 outside Ramadan in December 2026). */
const casablanca = (hhmm: string) => new Date(`2026-12-20T${hhmm}:00+01:00`);

describe('greeting', () => {
  it.each([
    [0, 'evening'], [4, 'evening'], [5, 'morning'], [11, 'morning'],
    [12, 'afternoon'], [17, 'afternoon'], [18, 'evening'], [23, 'evening'],
  ] as const)('maps hour %i to %s', (hour, period) => {
    expect(greetingPeriod(hour)).toBe(period);
  });

  it.each([
    ['04:59', 'Bonsoir'], ['05:00', 'Bonjour'], ['11:59', 'Bonjour'], ['12:00', 'Bon après-midi'],
    ['17:59', 'Bon après-midi'], ['18:00', 'Bonsoir'],
  ])('greets at %s Morocco time with « %s »', (time, word) => {
    expect(greeting(casablanca(time), null)).toBe(word);
  });

  it('uses Morocco time, not the browser time zone', () => {
    // 10:30 UTC = 11:30 in Casablanca (UTC+1): still the morning there.
    expect(greeting(new Date('2026-12-20T10:30:00Z'), null)).toBe('Bonjour');
    // 11:30 UTC = 12:30 in Casablanca: afternoon.
    expect(greeting(new Date('2026-12-20T11:30:00Z'), null)).toBe('Bon après-midi');
  });

  it('adds the first name of a signed-in user, and stays neutral otherwise', () => {
    expect(greeting(casablanca('09:00'), 'Amal')).toBe('Bonjour Amal');
    expect(greeting(casablanca('09:00'), '  ')).toBe('Bonjour');
    expect(greeting(casablanca('09:00'), undefined)).toBe('Bonjour');
  });
});
