import { EVENT_CATEGORY_LABELS, TravelEvent } from '../../../core/api/listing';
import { EVENT_TIMING_LABELS, eventTiming, formatAmount, formatDay, formatPeriod, formatTime } from '../shared/catalog-format';
import { CatalogQuery, CatalogUrlConfig, optionsOf } from '../shared/catalog-url';

export const EVENT_DATES_ERROR = 'La date de fin doit être postérieure ou égale à la date de début.';

/** `/catalog/events?name=&from=&to=&destinationId=&eventCategory=&sort=&page=` (GET /api/events). */
export const EVENT_URL: CatalogUrlConfig = {
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', placeholder: 'Festival, moussem, concert…', chip: (v) => `Nom : ${v}` },
    { key: 'from', label: 'Du', kind: 'date', chip: (v) => `À partir du ${formatDay(String(v))}` },
    { key: 'to', label: 'Au', kind: 'date', chip: (v) => `Jusqu’au ${formatDay(String(v))}` },
    { key: 'destinationId', label: 'Destination', kind: 'destination', chip: (v) => `Destination : ${v}` },
    {
      key: 'eventCategory',
      label: 'Catégorie',
      kind: 'select',
      allLabel: 'Toutes les catégories',
      options: optionsOf(EVENT_CATEGORY_LABELS),
      chip: (v) => EVENT_CATEGORY_LABELS[v as keyof typeof EVENT_CATEGORY_LABELS],
    },
  ],
  sortOptions: [
    { value: 'startDate,asc', label: 'Date (les plus proches)' },
    { value: 'startDate,desc', label: 'Date (les plus lointaines)' },
    { value: 'name,asc', label: 'Nom (A → Z)' },
    { value: 'price,asc', label: 'Prix croissant' },
    { value: 'createdAt,desc', label: 'Ajouts récents' },
  ],
  defaultSort: 'startDate,asc',
  pageSize: 12,
  // The API rejects `to` before `from` (400).
  validate: (query: CatalogQuery) =>
    query['from'] !== undefined && query['to'] !== undefined && String(query['to']) < String(query['from'])
      ? EVENT_DATES_ERROR
      : null,
};

export function eventLink(id: number): (string | number)[] {
  return ['/catalog/events', id];
}

export function eventFacts(item: TravelEvent): (string | null)[] {
  const time = formatTime(item.startTime);
  return [formatPeriod(item.startDate, item.endDate), time ? `à ${time}` : null];
}

/** "Gratuit" for a zero price, "120 MAD", or null when unknown. */
export function eventPrice(item: TravelEvent): string | null {
  return item.price === 0 ? 'Gratuit' : formatAmount(item.price);
}

export function eventStatus(item: TravelEvent): { label: string; tone: 'positive' | 'neutral' } {
  const timing = eventTiming(item.startDate, item.endDate);
  return { label: EVENT_TIMING_LABELS[timing], tone: timing === 'past' ? 'neutral' : 'positive' };
}
