import { itinerary, step, target } from '../itineraries/itinerary.testing';
import { readLegacyStep, readLegacyTrip, stepOf, tripFields, TripMeta, tripOf, visibleDescription, visibleNotes } from './planner-meta';
import { legacyStep, legacyTrip } from './planner-meta.testing';
import { BudgetAmounts, BudgetBreakdown } from '../../core/api/itinerary';
import { chronologicalOrder, distanceKm, planDays, priceUnitLabel, tripDates } from './planner-model';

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
  it('labels the unit of a published price', () => {
    const priced = (type: 'ACTIVITY' | 'ACCOMMODATION', price: number | null) =>
      target(type, 1, { price, priceUnit: price === null ? null : type === 'ACCOMMODATION' ? 'PER_NIGHT' : 'PER_PERSON' });
    expect(priceUnitLabel(priced('ACCOMMODATION', 900))).toBe('par nuit');
    expect(priceUnitLabel(priced('ACTIVITY', 150))).toBe('par personne (dès)');
    expect(priceUnitLabel(priced('ACTIVITY', null))).toBeNull();
  });

  it('takes the step costs and the day amounts from the server, without recomputing them', () => {
    const amounts = (accommodation: number, food: number, transportAndVisits: number): BudgetAmounts => ({
      accommodation,
      food,
      transportAndVisits,
      total: accommodation + food + transportAndVisits,
    });
    const budgetBreakdown = {
      daily: [
        { dayNumber: 1, date: '2027-04-03', planned: amounts(1000, 750, 750), estimated: amounts(900, 400, 140), over: false },
        { dayNumber: 2, date: '2027-04-04', planned: amounts(0, 750, 750), estimated: amounts(0, 900, 0), over: true },
      ],
      unscheduled: amounts(0, 120, 0),
    } as unknown as BudgetBreakdown;
    const trip = itinerary({
      startDate: '2027-04-03',
      endDate: '2027-04-04',
      budgetBreakdown,
      items: [
        // The published price (70 per person) is not multiplied here: the server cost (140) is shown as is.
        step(1, 0, { visitDate: '2027-04-03', target: target('ACTIVITY', 30, { price: 70, priceUnit: 'PER_PERSON' }), estimatedCost: 140, priceUnknown: false }),
        step(2, 1, { visitDate: '2027-04-03', target: target('ACCOMMODATION', 33, { price: 900, priceUnit: 'PER_NIGHT' }), estimatedCost: 81.52, unitPrice: 81.52, nightsCounted: 1, priceUnknown: false }),
        step(3, 2, { visitDate: '2027-04-04', target: target('ACTIVITY', 32), estimatedCost: null, priceUnknown: true }),
        step(4, 3, { visitDate: null, estimatedCost: null, priceUnknown: false }),
      ],
    });

    const days = planDays(trip);

    // Server amounts (here in euros for the riad: 81,52 a night) are kept as they are, never converted.
    expect(days[0].steps.map((st) => [st.cost, st.unitPrice, st.priceUnknown, st.nights])).toEqual([
      [140, null, false, null],
      [81.52, 81.52, false, 1],
    ]);
    expect(days.map((d) => [d.index, d.estimated?.total ?? null, d.planned?.total ?? null, d.over, d.unknownPrices])).toEqual([
      [1, 1440, 2500, false, 0],
      [2, 900, 1500, true, 1],
      [0, 120, null, false, 0],
    ]);
  });

  it('shows no amount when the server gives no budget (legacy response)', () => {
    const days = planDays(itinerary({ startDate: '2027-04-03', endDate: '2027-04-03', items: [step(1, 0, { visitDate: '2027-04-03', target: target('RESTAURANT', 31, { price: 200, priceUnit: 'PER_PERSON' }) })] }));
    expect(days[0].estimated).toBeNull();
    expect(days[0].planned).toBeNull();
    expect(days[0].steps[0].cost).toBeNull();
  });

  it('lists the trip days and measures distances', () => {
    expect(tripDates('2027-02-27', '2027-03-02')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
    expect(tripDates(null, '2027-03-02')).toEqual([]);
    // Marrakech → Essaouira: about 160 km as the crow flies.
    expect(Math.round(distanceKm({ latitude: 31.63, longitude: -8.0 }, { latitude: 31.51, longitude: -9.77 }))).toBe(168);
  });

  it('groups the steps by day with unknown prices and distances', () => {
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
    const days = planDays({ ...trip, items: trip.items.map((it) => ({ ...it, priceUnknown: it.target.type !== 'DESTINATION' && it.target.price === null })) });

    expect(days.map((d) => [d.index, d.date, d.steps.length, d.unknownPrices])).toEqual([
      [1, '2027-04-03', 2, 0],
      [2, '2027-04-04', 1, 1],
      [0, null, 1, 0],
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
