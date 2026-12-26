/** Test data builders for catalog specs (not used by the application). */
import { Activity, Restaurant, TravelEvent } from '../../../core/api/listing';

const base = (id: number) => ({
  id,
  destination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' },
  name: `Listing ${id}`,
  description: `Description ${id}`,
  address: null,
  latitude: null,
  longitude: null,
  imageUrl: null,
  status: 'ACTIVE' as const,
  createdAt: '',
  updatedAt: '',
});

export const restaurant = (id: number, overrides: Partial<Restaurant> = {}): Restaurant => ({
  ...base(id),
  name: `Restaurant ${id}`,
  cuisine: null,
  priceRange: null,
  averagePrice: null,
  openingHours: [],
  ...overrides,
});

export const activity = (id: number, overrides: Partial<Activity> = {}): Activity => ({
  ...base(id),
  name: `Activité ${id}`,
  activityCategory: 'EXCURSION',
  durationMinutes: null,
  price: null,
  ...overrides,
});

export const travelEvent = (id: number, overrides: Partial<TravelEvent> = {}): TravelEvent => ({
  ...base(id),
  name: `Événement ${id}`,
  eventCategory: 'FESTIVAL',
  startDate: '2099-06-20',
  endDate: '2099-06-23',
  startTime: null,
  price: null,
  ...overrides,
});
