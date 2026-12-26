/** Destination categories, as defined by the backend `DestinationCategory` enum. */
export type DestinationCategory =
  | 'BEACH'
  | 'DESERT'
  | 'MOUNTAIN'
  | 'MEDINA'
  | 'HISTORICAL_SITE'
  | 'CULTURAL'
  | 'NATURE'
  | 'CITY'
  | 'OTHER';

/** French labels, in display order. */
export const DESTINATION_CATEGORY_LABELS: Readonly<Record<DestinationCategory, string>> = {
  CITY: 'Ville',
  MEDINA: 'Médina',
  HISTORICAL_SITE: 'Site historique',
  CULTURAL: 'Culture',
  BEACH: 'Plage',
  MOUNTAIN: 'Montagne',
  DESERT: 'Désert',
  NATURE: 'Nature',
  OTHER: 'Autre',
};

/** Guards values coming from outside (URL, form) before they reach the API, which rejects unknown values (400). */
export function isDestinationCategory(value: unknown): value is DestinationCategory {
  return typeof value === 'string' && Object.hasOwn(DESTINATION_CATEGORY_LABELS, value);
}
