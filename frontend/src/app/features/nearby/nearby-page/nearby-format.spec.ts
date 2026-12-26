import { NearbyPlace } from '../../../core/api/nearby';
import {
  categoryLabel,
  detailLink,
  distanceBetween,
  formatDistance,
  hasValidPosition,
  placesAroundLandmark,
  priceLabel,
  sortedByDistance,
  toMapPoints,
} from './nearby-format';

const place = (overrides: Partial<NearbyPlace>): NearbyPlace => ({
  type: 'RESTAURANT',
  id: 1,
  name: 'Lieu',
  category: null,
  cuisine: null,
  city: 'Marrakech',
  region: 'Marrakech-Safi',
  latitude: 31.63,
  longitude: -7.99,
  distanceMeters: 100,
  imageUrl: null,
  startDate: null,
  endDate: null,
  price: null,
  ...overrides,
});

describe('nearby-format', () => {
  it.each([
    [0, '0 m'],
    [44, '40 m'],
    [856, '860 m'],
    [999, '1000 m'],
    [1000, '1 km'],
    [3240, '3,2 km'],
    [9960, '10 km'],
    [12400, '12 km'],
  ])('formats %i m as « %s »', (meters, text) => {
    expect(formatDistance(meters)).toBe(text);
  });

  it('links each type to its existing detail page', () => {
    expect(detailLink({ type: 'DESTINATION', id: 3 })).toBe('/destinations/3');
    expect(detailLink({ type: 'ACCOMMODATION', id: 4 })).toBe('/catalog/accommodations/4');
    expect(detailLink({ type: 'RESTAURANT', id: 5 })).toBe('/catalog/restaurants/5');
    expect(detailLink({ type: 'ACTIVITY', id: 6 })).toBe('/catalog/activities/6');
    expect(detailLink({ type: 'EVENT', id: 7 })).toBe('/catalog/events/7');
  });

  it('labels the category of each type, the cuisine for restaurants', () => {
    expect(categoryLabel(place({ type: 'DESTINATION', category: 'MEDINA' }))).toBe('Médina');
    expect(categoryLabel(place({ type: 'ACCOMMODATION', category: 'RIAD' }))).toBe('Riad');
    expect(categoryLabel(place({ type: 'EVENT', category: 'FESTIVAL' }))).toBe('Festival');
    expect(categoryLabel(place({ type: 'ACTIVITY', category: 'GUIDED_TOUR' }))).toBeTruthy();
    expect(categoryLabel(place({ type: 'RESTAURANT', cuisine: ' Marocaine ' }))).toBe('Marocaine');
    expect(categoryLabel(place({ type: 'RESTAURANT', cuisine: null }))).toBeNull();
    expect(categoryLabel(place({ type: 'ACTIVITY', category: 'UNKNOWN' }))).toBeNull();
  });

  it('builds one marker per listed place, in the same order, with ids unique across types', () => {
    const points = toMapPoints([
      place({ type: 'DESTINATION', id: 1, category: 'BEACH', name: 'Plage' }),
      place({ type: 'RESTAURANT', id: 1, name: 'Café' }),
      place({ type: 'ACTIVITY', id: 2, name: 'Balade' }),
    ]);
    expect(points.map((p) => p.id)).toEqual([0, 1, 2]);
    expect(points.map((p) => p.name)).toEqual(['Plage', 'Café', 'Balade']);
    expect(points.map((p) => p.category)).toEqual(['BEACH', 'restaurant', 'activity']);
  });

  it('measures great-circle distances like the server (Haversine, mean Earth radius)', () => {
    expect(distanceBetween({ latitude: 33.5731, longitude: -7.5898 }, { latitude: 34.0209, longitude: -6.8416 })).toBeCloseTo(85_201, -1);
    expect(distanceBetween({ latitude: 31.626, longitude: -7.989 }, { latitude: 31.636, longitude: -7.989 })).toBeCloseTo(1_112, -1);
    expect(distanceBetween({ latitude: 31.6, longitude: -8 }, { latitude: 31.6, longitude: -8 })).toBe(0);
  });

  it('keeps the places around a landmark within the radius, once each, nearest first', () => {
    const landmark = { latitude: 31.62375, longitude: -7.99355 };
    const near = place({ type: 'ACCOMMODATION', id: 1, name: 'B', latitude: 31.6245, longitude: -7.994, distanceMeters: 999 });
    const sameDistance = place({ type: 'ACCOMMODATION', id: 2, name: 'a', latitude: 31.6245, longitude: -7.994 });
    const far = place({ type: 'ACCOMMODATION', id: 3, name: 'Loin', latitude: 31.638, longitude: -7.9936 });
    const outside = place({ type: 'ACCOMMODATION', id: 4, name: 'Dehors', latitude: 31.66, longitude: -7.9936 });
    const invalid = place({ type: 'ACCOMMODATION', id: 5, latitude: Number.NaN });
    const outOfRange = place({ type: 'ACCOMMODATION', id: 6, latitude: 95 });
    const sameIdOtherType = place({ type: 'RESTAURANT', id: 1, name: 'Resto', latitude: 31.63, longitude: -7.993 });

    const result = placesAroundLandmark(landmark, [far, outside, near, invalid, sameDistance, near, outOfRange, sameIdOtherType], 2);

    expect(result.map((p) => `${p.type}-${p.id}`)).toEqual(['ACCOMMODATION-2', 'ACCOMMODATION-1', 'RESTAURANT-1', 'ACCOMMODATION-3']);
    expect(result[1].distanceMeters).toBe(Math.round(distanceBetween(landmark, near)));
    expect(result.every((p, i) => i === 0 || result[i - 1].distanceMeters <= p.distanceMeters)).toBe(true);
    expect(placesAroundLandmark(landmark, [], 2)).toEqual([]);
  });

  it('labels the known prices by type and never invents one', () => {
    expect(priceLabel({ type: 'ACCOMMODATION', price: 850 })).toBe('dès 850 MAD / nuit');
    expect(priceLabel({ type: 'ACTIVITY', price: 99.5 })).toBe('99,50 MAD / pers.');
    expect(priceLabel({ type: 'EVENT', price: 0 })).toBe('0 MAD / pers.');
    expect(priceLabel({ type: 'RESTAURANT', price: 120 })).toBe('120 MAD / pers. en moyenne');
    expect(priceLabel({ type: 'ACCOMMODATION', price: null })).toBeNull();
    expect(priceLabel({ type: 'DESTINATION', price: 10 })).toBeNull();
    expect(priceLabel({ type: 'ACTIVITY', price: -1 })).toBeNull();
  });

  it('accepts only finite coordinates within their ranges', () => {
    expect(hasValidPosition({ latitude: 34.02414, longitude: -6.82279 })).toBe(true);
    expect(hasValidPosition({ latitude: 0, longitude: 0 })).toBe(true);
    expect(hasValidPosition({ latitude: Number.NaN, longitude: -6.8 })).toBe(false);
    expect(hasValidPosition({ latitude: 34, longitude: Number.POSITIVE_INFINITY })).toBe(false);
    expect(hasValidPosition({ latitude: null, longitude: -6.8 })).toBe(false);
    expect(hasValidPosition({ latitude: undefined, longitude: undefined })).toBe(false);
    expect(hasValidPosition({ latitude: '34', longitude: '-6.8' })).toBe(false);
    expect(hasValidPosition({ latitude: 91, longitude: -6.8 })).toBe(false);
    expect(hasValidPosition({ latitude: 34, longitude: -181 })).toBe(false);
  });

  it('orders every type in one list by distance only, never by type or category', () => {
    const places = [
      place({ type: 'EVENT', id: 1, name: 'Festival', distanceMeters: 900 }),
      place({ type: 'DESTINATION', id: 2, name: 'Rabat', category: 'CITY', distanceMeters: 50 }),
      place({ type: 'RESTAURANT', id: 3, name: 'Dar Naji', distanceMeters: 90 }),
      place({ type: 'ACTIVITY', id: 4, name: 'Tour Hassan', category: 'MONUMENT', distanceMeters: 1700 }),
      place({ type: 'ACCOMMODATION', id: 5, name: 'Riad Kalaa', category: 'RIAD', distanceMeters: 700 }),
      place({ type: 'ACTIVITY', id: 6, name: 'Quad', category: 'ADVENTURE', distanceMeters: 60 }),
    ];
    expect(sortedByDistance(places).map((p) => p.distanceMeters)).toEqual([50, 60, 90, 700, 900, 1700]);
    expect(sortedByDistance(places).map((p) => p.type)).toEqual([
      'DESTINATION', 'ACTIVITY', 'RESTAURANT', 'ACCOMMODATION', 'EVENT', 'ACTIVITY',
    ]);
    // The input is not modified.
    expect(places[0].name).toBe('Festival');
  });

  it('breaks distance ties by name then id, whatever the type, and keeps each place once', () => {
    const tied = [
      place({ type: 'RESTAURANT', id: 9, name: 'Zellige', distanceMeters: 100 }),
      place({ type: 'ACCOMMODATION', id: 1, name: 'Atlas', distanceMeters: 100 }),
      place({ type: 'EVENT', id: 4, name: 'école', distanceMeters: 100 }),
      place({ type: 'DESTINATION', id: 3, name: 'Médina', distanceMeters: 100 }),
      place({ type: 'ACTIVITY', id: 7, name: 'Médina', distanceMeters: 100 }),
      place({ type: 'ACTIVITY', id: 2, name: 'Médina', distanceMeters: 100 }),
      place({ type: 'ACCOMMODATION', id: 1, name: 'Atlas', distanceMeters: 100 }),
    ];
    expect(sortedByDistance(tied).map((p) => `${p.type}-${p.id}`)).toEqual([
      'ACCOMMODATION-1', 'EVENT-4', 'ACTIVITY-2', 'DESTINATION-3', 'ACTIVITY-7', 'RESTAURANT-9',
    ]);
    // Same id in two types: two different places, both kept.
    expect(sortedByDistance([place({ type: 'DESTINATION', id: 1 }), place({ type: 'RESTAURANT', id: 1 })])).toHaveLength(2);
    expect(sortedByDistance([])).toEqual([]);
  });
});
