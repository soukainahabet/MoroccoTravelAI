import { filterDestinations, isTravelTheme, normalizeSearchText } from './home-search';
import { POPULAR_DESTINATIONS } from './home.data';

const names = (query: string, theme: Parameters<typeof filterDestinations>[2] = null) =>
  filterDestinations(POPULAR_DESTINATIONS, query, theme).map((d) => d.name);

describe('home search', () => {
  it('normalizes case, accents and surrounding spaces', () => {
    expect(normalizeSearchText('  Fès MÉDINA ')).toBe('fes medina');
    expect(normalizeSearchText('Drâa-Tafilalet')).toBe('draa-tafilalet');
  });

  it('returns every destination, in order, without criteria', () => {
    expect(names('')).toEqual(POPULAR_DESTINATIONS.map((d) => d.name));
    expect(names('   ')).toHaveLength(POPULAR_DESTINATIONS.length);
  });

  it('matches names without accents and partial words', () => {
    expect(names('fes')).toEqual(['Fès']);
    expect(names('chaou')).toEqual(['Chefchaouen']);
    // "marra" also matches the Marrakech-Safi region of Essaouira and Toubkal.
    expect(names('marra')).toEqual(['Marrakech', 'Essaouira', 'Toubkal']);
  });

  it('matches regions, descriptions and keywords', () => {
    expect(names('souss')).toEqual(['Agadir']);
    expect(names('dunes')).toEqual(['Merzouga']);
    expect(names('surf')).toEqual(['Essaouira', 'Agadir']); // "kitesurf" in Essaouira
    expect(names('medina')).toEqual(['Marrakech', 'Chefchaouen', 'Fès', 'Essaouira']);
  });

  it('requires every word of the query', () => {
    expect(names('medina ocean')).toEqual(['Essaouira']);
    expect(names('dunes plage')).toEqual([]);
  });

  it('filters by theme, alone or combined with the query', () => {
    expect(names('', 'beaches')).toEqual(['Essaouira', 'Agadir']);
    expect(names('', 'adventure')).toEqual(['Agadir', 'Merzouga', 'Toubkal']);
    expect(names('medina', 'nature')).toEqual(['Chefchaouen']);
  });

  it('gives every destination at least one theme and an existing search link', () => {
    for (const destination of POPULAR_DESTINATIONS) {
      expect(destination.themes.length, destination.name).toBeGreaterThan(0);
      expect(Object.keys(destination.search).length, destination.name).toBe(1);
    }
  });

  it('recognizes only the four homepage themes', () => {
    expect(['culture', 'nature', 'adventure', 'beaches'].every(isTravelTheme)).toBe(true);
    expect(isTravelTheme('BEACH')).toBe(false);
    expect(isTravelTheme('')).toBe(false);
    expect(isTravelTheme(undefined)).toBe(false);
  });
});
