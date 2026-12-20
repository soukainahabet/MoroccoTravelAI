import { itinerary, step, target } from '../itineraries/itinerary.testing';
import { readLegacyStep, readLegacyTrip, stepOf, tripFields, TripMeta, tripOf, visibleDescription, visibleNotes } from './planner-meta';
import { legacyStep, legacyTrip } from './planner-meta.testing';
import { chronologicalOrder, distanceKm, planDays, priceUnitLabel, stepCost, tripDates } from './planner-model';

const META: TripMeta = { profile: 'FAMILY', travellers: 4, budget: 6000, destinationId: 7, preferences: ['NATURE', 'MUSEUM'] };

describe('planner metadata', () => {
  it('reads the typed fields of a planner trip, without any legacy block in the text', () => {
    const trip = itinerary({
      description: 'Vacances de printemps',
      travelerProfile: 'FAMILY',
      travelerCount: 4,
      budget: 6000,
      mainDestination: { id: 7, name: 'Médina', city: 'Fès', region: 'Fès-Meknès' },
      preferences: ['NATURE', 'MUSEUM'],
    });
    expect(tripOf(trip)).toEqual({ text: 'Vacances de printemps', meta: META });
    expect(tripOf({ ...trip, mainDestinationId: 7 } as never).meta?.destinationId).toBe(7);
    expect(tripFields(META)).toEqual({ travelerProfile: 'FAMILY', travelerCount: 4, budget: 6000, mainDestinationId: 7, preferences: ['NATURE', 'MUSEUM'] });
    expect(tripFields(null)).toEqual({ travelerProfile: null, travelerCount: null, budget: null, mainDestinationId: null, preferences: [] });
  });

  it('deduces the travellers of solo and couple trips', () => {
    expect(tripOf(itinerary({ travelerProfile: 'COUPLE', travelerCount: null })).meta?.travellers).toBe(2);
    expect(tripOf(itinerary({ travelerProfile: 'FRIENDS', travelerCount: null })).meta?.travellers).toBe(1);
  });

  it('falls back on the legacy block saved before V11, and hides it', () => {
    const description = legacyTrip('  Vacances de printemps ', META);
    expect(tripOf(itinerary({ description }))).toEqual({ text: 'Vacances de printemps', meta: META });
    expect(visibleDescription(description)).toBe('Vacances de printemps');
    // Typed fields win over a block that was not removed yet.
    expect(tripOf(itinerary({ description, travelerProfile: 'SOLO', travelerCount: 1, preferences: [] })).meta).toEqual({
      profile: 'SOLO', travellers: 1, budget: null, destinationId: null, preferences: [],
    });
  });

  it('treats ordinary or damaged descriptions as free text', () => {
    expect(readLegacyTrip('Un voyage')).toEqual({ text: 'Un voyage', meta: null });
    expect(readLegacyTrip(null)).toEqual({ text: '', meta: null });
    expect(readLegacyTrip('x [mt-planner]{oops').meta).toBeNull();
    expect(readLegacyTrip('[mt-planner]{"v":1,"p":"ALIEN","n":1}').meta).toBeNull();
    expect(readLegacyTrip('[mt-planner]{"v":1,"p":"SOLO","n":-3,"b":-5,"d":"x","pr":["NATURE","BAD"]}').meta).toEqual({
      profile: 'SOLO',
      travellers: 1,
      budget: null,
      destinationId: null,
      preferences: ['NATURE'],
    });
  });

  it('reads the step time and meal from the typed fields, else from the legacy block', () => {
    const restaurant = target('RESTAURANT', 31);
    expect(stepOf(step(1, 0, { target: restaurant, startTime: '12:30:00', mealType: 'LUNCH', notes: 'Terrasse' }))).toEqual({
      text: 'Terrasse',
      meta: { kind: 'restaurant', time: '12:30', meal: 'LUNCH' },
    });
    const legacy = legacyStep('Réserver la veille', { kind: 'restaurant', time: '12:30', meal: 'LUNCH' });
    expect(stepOf(step(2, 0, { target: restaurant, notes: legacy }))).toEqual({
      text: 'Réserver la veille',
      meta: { kind: 'restaurant', time: '12:30', meal: 'LUNCH' },
    });
    expect(visibleNotes(legacy)).toBe('Réserver la veille');
    // The kind comes from the target type; a meal only applies to a restaurant.
    expect(stepOf(step(3, 0, { target: target('ACTIVITY', 40), notes: legacyStep('', { kind: 'restaurant', time: '09:00', meal: 'LUNCH' }) })).meta).toEqual({
      kind: 'activity', time: '09:00', meal: null,
    });
    expect(readLegacyStep('Simple note')).toEqual({ text: 'Simple note', meta: { time: null, meal: null } });
    expect(readLegacyStep('[mt]{"k":"x","t":"25:00","m":"BRUNCH"}').meta).toEqual({ time: null, meal: null });
  });
});

describe('planner model', () => {
  it('estimates costs from the published prices only', () => {
    const priced = (type: 'ACTIVITY' | 'RESTAURANT' | 'EVENT' | 'ACCOMMODATION', price: number | null) =>
      target(type, 1, { price, priceUnit: price === null ? null : type === 'ACCOMMODATION' ? 'PER_NIGHT' : 'PER_PERSON' });
    expect(stepCost(priced('ACTIVITY', 150), 4)).toEqual({ cost: 600, unknown: false });
    expect(stepCost(priced('RESTAURANT', 120), 2)).toEqual({ cost: 240, unknown: false });
    expect(stepCost(priced('EVENT', 0), 3)).toEqual({ cost: 0, unknown: false });
    expect(stepCost(priced('ACCOMMODATION', 900), 4)).toEqual({ cost: 900, unknown: false });
    expect(stepCost(priced('ACTIVITY', null), 4)).toEqual({ cost: null, unknown: true });
    expect(stepCost(target('DESTINATION', 1), 4)).toEqual({ cost: null, unknown: false });
    expect(priceUnitLabel(priced('ACCOMMODATION', 900))).toBe('par nuit');
    expect(priceUnitLabel(priced('ACTIVITY', null))).toBeNull();
  });

  it('lists the trip days and measures distances', () => {
    expect(tripDates('2027-02-27', '2027-03-02')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
    expect(tripDates(null, '2027-03-02')).toEqual([]);
    // Marrakech → Essaouira: about 160 km as the crow flies.
    expect(Math.round(distanceKm({ latitude: 31.63, longitude: -8.0 }, { latitude: 31.51, longitude: -9.77 }))).toBe(168);
  });

  it('groups the steps by day with day totals, unknown prices and distances', () => {
    const trip = itinerary({
      startDate: '2027-04-03',
      endDate: '2027-04-04',
      items: [
        step(1, 0, { visitDate: '2027-04-03', startTime: '09:30:00', target: target('ACTIVITY', 30, { price: 70, priceUnit: 'PER_PERSON', latitude: 31.64, longitude: -8.0 }) }),
        step(2, 1, { visitDate: '2027-04-03', startTime: '12:30:00', mealType: 'LUNCH', target: target('RESTAURANT', 31, { price: 200, priceUnit: 'PER_PERSON', latitude: 31.63, longitude: -7.99 }) }),
        step(3, 2, { visitDate: '2027-04-04', target: target('ACTIVITY', 32) }),
        step(4, 3, { visitDate: null }),
      ],
    });
    const days = planDays(trip, META);

    expect(days.map((d) => [d.index, d.date, d.steps.length, d.total, d.unknownPrices])).toEqual([
      [1, '2027-04-03', 2, 1080, 0],
      [2, '2027-04-04', 1, 0, 1],
      [0, null, 1, 0, 0],
    ]);
    expect(days[0].steps[0].distanceKm).toBeNull();
    expect(days[0].steps[1].distanceKm).toBeCloseTo(1.43, 1);
    expect(days[0].steps[1].meta).toEqual({ kind: 'restaurant', time: '12:30', meal: 'LUNCH' });
  });

  it('orders the steps by day, then by time, keeping untimed steps after the timed ones', () => {
    const at = (id: number, position: number, visitDate: string | null, time: string | null) => step(id, position, { visitDate, startTime: time });
    expect(
      chronologicalOrder([at(1, 0, '2027-04-04', '09:00'), at(2, 1, '2027-04-03', '20:00'), at(3, 2, '2027-04-03', null), at(4, 3, '2027-04-03', '08:30'), at(5, 4, null, null)]),
    ).toEqual([4, 2, 3, 1, 5]);
  });
});
