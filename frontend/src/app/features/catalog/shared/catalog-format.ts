import { DayOfWeek, OpeningHours } from '../../../core/api/listing';
import { formatTime } from '../accommodations/accommodation-format';

/** Display helpers of the restaurant, activity and event pages (French locale). */

const INTEGER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const CENTS = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1 200 MAD", "99,50 MAD"; null when unknown. */
export function formatAmount(value: number | null | undefined): string | null {
  return formatMoney(value, 'MAD');
}

const RATE = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 8 });

/** Exchange rate in French ("0,090582"), as published: up to 8 decimals. */
export function formatRate(value: number): string {
  return RATE.format(value);
}

/** "1 200 EUR", "81,52 EUR": an amount already in `currency` (never converted here); null when unknown. */
export function formatMoney(value: number | null | undefined, currency: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return `${(Number.isInteger(value) ? INTEGER : CENTS).format(value)} ${currency}`;
}

/** Today's calendar day in Morocco (`yyyy-MM-dd`), whatever the browser's time zone. */
export function moroccoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(now);
}

/** Hour of the day (0–23) in Morocco, whatever the browser's time zone. */
export function moroccoHour(now: Date = new Date()): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', hourCycle: 'h23' }).format(now);
  return Number(hour);
}

function calendarDay(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const SHORT_DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** "12 mars 2027"; the raw value when it is not a calendar day. */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const day = calendarDay(iso);
  return day ? DAY_FORMAT.format(day) : iso;
}

/** "le 12 mars 2027" or "du 12 mars au 14 mars 2027". */
export function formatPeriod(start: string, end: string): string {
  if (!end || start === end) {
    return `le ${formatDay(start)}`;
  }
  const [from, to] = [calendarDay(start), calendarDay(end)];
  if (from && to && from.getFullYear() === to.getFullYear()) {
    return `du ${SHORT_DAY_FORMAT.format(from)} au ${formatDay(end)}`;
  }
  return `du ${formatDay(start)} au ${formatDay(end)}`;
}

export type EventTiming = 'upcoming' | 'ongoing' | 'past';

export const EVENT_TIMING_LABELS: Readonly<Record<EventTiming, string>> = {
  upcoming: 'À venir',
  ongoing: 'En cours',
  past: 'Terminé',
};

/** Position of an event relative to `today` (ISO days compare as strings). */
export function eventTiming(start: string, end: string, today: string = moroccoToday()): EventTiming {
  if (end < today) return 'past';
  if (start > today) return 'upcoming';
  return 'ongoing';
}

export const DAY_LABELS: Readonly<Record<DayOfWeek, string>> = {
  MONDAY: 'Lundi',
  TUESDAY: 'Mardi',
  WEDNESDAY: 'Mercredi',
  THURSDAY: 'Jeudi',
  FRIDAY: 'Vendredi',
  SATURDAY: 'Samedi',
  SUNDAY: 'Dimanche',
};

export interface DaySchedule {
  readonly day: DayOfWeek;
  readonly label: string;
  /** "12 h – 15 h", one per opening slot; empty when the API gives no slot that day. */
  readonly slots: readonly string[];
}

/** Opening hours grouped by day, Monday first, slots in time order. */
export function weekSchedule(hours: readonly OpeningHours[]): DaySchedule[] {
  return (Object.keys(DAY_LABELS) as DayOfWeek[]).map((day) => ({
    day,
    label: DAY_LABELS[day],
    slots: hours
      .filter((slot) => slot.dayOfWeek === day)
      .sort((a, b) => a.opensAt.localeCompare(b.opensAt))
      .map((slot) => `${formatTime(slot.opensAt) ?? slot.opensAt} – ${formatTime(slot.closesAt) ?? slot.closesAt}`),
  }));
}

export { formatTime };
