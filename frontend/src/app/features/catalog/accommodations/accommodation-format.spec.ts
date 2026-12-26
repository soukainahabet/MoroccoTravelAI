import { formatTime, starsLabel } from './accommodation-format';

describe('accommodation formatting', () => {
  it('formats check-in and check-out times from the API', () => {
    expect(formatTime('14:00:00')).toBe('14 h');
    expect(formatTime('11:30:00')).toBe('11 h 30');
    expect(formatTime('09:00')).toBe('9 h');
    for (const value of [null, undefined, '', '25:00:00', '12:75:00', 'midi']) {
      expect(formatTime(value), String(value)).toBeNull();
    }
  });

  it('words star ratings', () => {
    expect(starsLabel(1)).toBe('1 étoile');
    expect(starsLabel(4)).toBe('4 étoiles');
    expect(starsLabel(null)).toBeNull();
    expect(starsLabel(0)).toBeNull();
  });
});
