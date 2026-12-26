import { Itinerary, ItineraryItem, TargetSummary, TargetType } from '../../core/api/itinerary';

/** A step target; a listing's coordinates and price are null unless given. */
export function target(type: TargetType, id: number, overrides: Partial<TargetSummary> = {}): TargetSummary {
  return {
    type,
    id,
    name: `Élément ${id}`,
    city: 'Fès',
    region: 'Fès-Meknès',
    imageUrl: null,
    destinationId: type === 'DESTINATION' ? id : 4,
    latitude: null,
    longitude: null,
    price: null,
    priceUnit: null,
    ...overrides,
  };
}

export function step(id: number, position: number, overrides: Partial<ItineraryItem> = {}): ItineraryItem {
  return {
    id,
    position,
    target: target('DESTINATION', 100 + id, { name: `Étape ${id}` }),
    visitDate: null,
    startTime: null,
    durationMinutes: null,
    mealType: null,
    notes: null,
    ...overrides,
  };
}

export function itinerary(overrides: Partial<Itinerary> = {}): Itinerary {
  return {
    id: 3,
    title: 'Une semaine dans le Nord',
    description: 'Fès, Chefchaouen et Tanger.',
    startDate: '2027-04-03',
    endDate: '2027-04-09',
    travelerProfile: null,
    travelerCount: null,
    budget: null,
    mainDestination: null,
    preferences: [],
    items: [],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
    ...overrides,
  };
}
