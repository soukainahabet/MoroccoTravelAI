import { TargetSummary, TargetType } from './itinerary';

/** French label of the kind of a favourite, review or reservation target. */
export const TARGET_TYPE_LABELS: Readonly<Record<TargetType, string>> = {
  DESTINATION: 'Destination',
  ACCOMMODATION: 'Hébergement',
  RESTAURANT: 'Restaurant',
  ACTIVITY: 'Activité',
  EVENT: 'Événement',
};

const TARGET_PATHS: Readonly<Record<TargetType, string>> = {
  DESTINATION: '/destinations',
  ACCOMMODATION: '/catalog/accommodations',
  RESTAURANT: '/catalog/restaurants',
  ACTIVITY: '/catalog/activities',
  EVENT: '/catalog/events',
};

/** Router link to the public page of a destination or listing. */
export function targetLink(target: Pick<TargetSummary, 'type' | 'id'>): (string | number)[] {
  return [TARGET_PATHS[target.type], target.id];
}

/** The target of a favourite or review: a destination OR a listing. */
export type TargetRef = { kind: 'destination'; id: number } | { kind: 'listing'; id: number };

/** True when a target summary designates the given reference. */
export function matchesTarget(summary: Pick<TargetSummary, 'type' | 'id'>, ref: TargetRef): boolean {
  return summary.id === ref.id && (summary.type === 'DESTINATION') === (ref.kind === 'destination');
}

/** Body fragment `{destinationId}` or `{listingId}` of a reference. */
export function targetBody(ref: TargetRef): { destinationId: number } | { listingId: number } {
  return ref.kind === 'destination' ? { destinationId: ref.id } : { listingId: ref.id };
}
