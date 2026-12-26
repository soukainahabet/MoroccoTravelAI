import { PRICE_RANGE_LABELS, Restaurant } from '../../../core/api/listing';
import { CatalogUrlConfig, optionsOf } from '../shared/catalog-url';
import { formatAmount } from '../shared/catalog-format';

/** `/catalog/restaurants?name=&cuisine=&destinationId=&priceRange=&sort=&page=` (GET /api/restaurants). */
export const RESTAURANT_URL: CatalogUrlConfig = {
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', placeholder: 'Nom d’un restaurant…', chip: (v) => `Nom : ${v}` },
    { key: 'cuisine', label: 'Cuisine', kind: 'text', placeholder: 'Ex. marocaine', chip: (v) => `Cuisine : ${v}` },
    { key: 'destinationId', label: 'Destination', kind: 'destination', chip: (v) => `Destination : ${v}` },
    {
      key: 'priceRange',
      label: 'Gamme de prix',
      kind: 'select',
      allLabel: 'Toutes les gammes',
      options: optionsOf(PRICE_RANGE_LABELS),
      chip: (v) => PRICE_RANGE_LABELS[v as keyof typeof PRICE_RANGE_LABELS],
    },
  ],
  sortOptions: [
    { value: 'name,asc', label: 'Nom (A → Z)' },
    { value: 'name,desc', label: 'Nom (Z → A)' },
    { value: 'averagePrice,asc', label: 'Prix moyen croissant' },
    { value: 'averagePrice,desc', label: 'Prix moyen décroissant' },
    { value: 'createdAt,desc', label: 'Ajouts récents' },
  ],
  defaultSort: 'name,asc',
  pageSize: 12,
};

export function restaurantLink(id: number): (string | number)[] {
  return ['/catalog/restaurants', id];
}

/** Short facts of a restaurant card: cuisine and price range. */
export function restaurantFacts(item: Restaurant): (string | null)[] {
  return [item.cuisine, item.priceRange ? PRICE_RANGE_LABELS[item.priceRange] : null];
}

/** "≈ 250 MAD" (average price), null when unknown. */
export function restaurantPrice(item: Restaurant): string | null {
  return formatAmount(item.averagePrice);
}
