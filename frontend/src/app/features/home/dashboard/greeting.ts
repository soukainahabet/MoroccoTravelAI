import { moroccoHour } from '../../catalog/shared/catalog-format';

/** Greeting periods, in Morocco local time: 05:00–11:59, 12:00–17:59, 18:00–04:59. */
export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

export const GREETING_WORDS: Readonly<Record<GreetingPeriod, string>> = {
  morning: 'Bonjour',
  afternoon: 'Bon après-midi',
  evening: 'Bonsoir',
};

export function greetingPeriod(hour: number): GreetingPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** "Bonsoir Amal" for a signed-in user, "Bonsoir" for a visitor (the hour is read in Africa/Casablanca). */
export function greeting(now: Date, firstName: string | null | undefined): string {
  const word = GREETING_WORDS[greetingPeriod(moroccoHour(now))];
  const name = firstName?.trim();
  return name ? `${word} ${name}` : word;
}
