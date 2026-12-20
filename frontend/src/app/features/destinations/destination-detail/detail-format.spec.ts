import {
  formatDuration,
  formatForecastDay,
  formatPrice,
  formatRating,
  formatTemperature,
  mapLink,
  parseDestinationId,
  weatherInfo,
} from './detail-format';

describe('detail formatting', () => {
  it('maps WMO weather codes to a French label and an icon', () => {
    expect(weatherInfo(0)).toEqual({ label: 'Ciel dégagé', icon: 'sun' });
    expect(weatherInfo(2).icon).toBe('partly');
    expect(weatherInfo(45).label).toBe('Brouillard');
    expect(weatherInfo(53).icon).toBe('drizzle');
    expect(weatherInfo(63).icon).toBe('rain');
    expect(weatherInfo(81).icon).toBe('rain');
    expect(weatherInfo(75).icon).toBe('snow');
    expect(weatherInfo(95).label).toBe('Orage');
    expect(weatherInfo(null).label).toBe('Conditions inconnues');
    expect(weatherInfo(42).label).toBe('Conditions variables');
  });

  it('formats a forecast day without time zone shift', () => {
    expect(formatForecastDay('2026-12-21')).toBe('lun. 21');
    expect(formatForecastDay('n/a')).toBe('n/a');
  });

  it('formats temperatures, prices, durations and ratings', () => {
    expect(formatTemperature(17.6)).toBe('18°');
    expect(formatTemperature(null)).toBe('–');
    expect(formatPrice(1200)?.replace(/\s/g, ' ')).toBe('1 200 MAD');
    expect(formatPrice(null)).toBeNull();
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(90)).toBe('1 h 30');
    expect(formatDuration(0)).toBeNull();
    expect(formatRating(4.333)).toBe('4,3');
    expect(formatRating(null)).toBe('–');
  });

  it('accepts only positive integer ids from the URL', () => {
    expect(parseDestinationId('12')).toBe(12);
    for (const raw of ['0', '-1', 'abc', '1.5', '1e3', ' 3', '', undefined, '99999999999999999999']) {
      expect(parseDestinationId(raw), String(raw)).toBeNull();
    }
  });

  it('builds an OpenStreetMap link', () => {
    expect(mapLink(31.6295, -7.9811)).toBe(
      'https://www.openstreetmap.org/?mlat=31.62950&mlon=-7.98110#map=13/31.62950/-7.98110',
    );
  });
});
