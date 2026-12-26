import { PopularDestination, TravelTheme } from './home.data';

/** Lower case without diacritics, so that "fes" finds "Fès" and "medina" finds "médina". */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr').trim();
}

/**
 * Filters the homepage destinations (static data, no API call).
 * Every word of the query must appear in the name, region, description or keywords;
 * the theme, when given, must be one of the destination's themes.
 */
export function filterDestinations(
  destinations: readonly PopularDestination[],
  query: string,
  theme: TravelTheme | null,
): PopularDestination[] {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  return destinations.filter((destination) => {
    if (theme && !destination.themes.includes(theme)) {
      return false;
    }
    const haystack = normalizeSearchText(
      [destination.name, destination.region, destination.description, ...destination.keywords].join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
}

export function isTravelTheme(value: unknown): value is TravelTheme {
  return value === 'culture' || value === 'nature' || value === 'adventure' || value === 'beaches';
}
