import { Activity, ACTIVITY_CATEGORY_LABELS } from '../../../core/api/listing';
import { formatDuration } from '../../destinations/destination-detail/detail-format';
import { formatAmount } from '../shared/catalog-format';
import { CatalogUrlConfig, optionsOf } from '../shared/catalog-url';

/** `/catalog/activities?name=&maxPrice=&destinationId=&activityCategory=&sort=&page=` (GET /api/activities). */
export const ACTIVITY_URL: CatalogUrlConfig = {
  fields: [
    { key: 'name', label: 'Nom', kind: 'text', placeholder: 'Excursion, visite, atelier…', chip: (v) => `Nom : ${v}` },
    { key: 'maxPrice', label: 'Prix max. (MAD)', kind: 'price', placeholder: 'Ex. 300', chip: (v) => `Jusqu’à ${formatAmount(Number(v))}` },
    { key: 'destinationId', label: 'Destination', kind: 'destination', chip: (v) => `Destination : ${v}` },
    {
      key: 'activityCategory',
      label: 'Catégorie',
      kind: 'select',
      allLabel: 'Toutes les catégories',
      options: optionsOf(ACTIVITY_CATEGORY_LABELS),
      chip: (v) => ACTIVITY_CATEGORY_LABELS[v as keyof typeof ACTIVITY_CATEGORY_LABELS],
    },
  ],
  sortOptions: [
    { value: 'name,asc', label: 'Nom (A → Z)' },
    { value: 'name,desc', label: 'Nom (Z → A)' },
    { value: 'price,asc', label: 'Prix croissant' },
    { value: 'price,desc', label: 'Prix décroissant' },
    { value: 'durationMinutes,asc', label: 'Durée la plus courte' },
    { value: 'createdAt,desc', label: 'Ajouts récents' },
  ],
  defaultSort: 'name,asc',
  pageSize: 12,
};

export function activityLink(id: number): (string | number)[] {
  return ['/catalog/activities', id];
}

export function activityFacts(item: Activity): (string | null)[] {
  return [formatDuration(item.durationMinutes)];
}
