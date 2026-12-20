import { StepKind, TripMeta } from './planner-meta';

/**
 * Writers of the legacy text format (before V11), for the tests only: the application no longer writes it,
 * it only reads it as a fallback for the data saved before the migration.
 */
export function legacyTrip(text: string, meta: TripMeta): string {
  const block = `[mt-planner]${JSON.stringify({ v: 1, p: meta.profile, n: meta.travellers, b: meta.budget, d: meta.destinationId, pr: meta.preferences })}`;
  const body = text.trim();
  return body ? `${body}\n\n${block}` : block;
}

export function legacyStep(text: string, meta: { kind: StepKind | null; time: string | null; meal: string | null }): string {
  const block = `[mt]${JSON.stringify({ k: meta.kind, t: meta.time, m: meta.meal })}`;
  const body = text.trim();
  return body ? `${block}\n${body}` : block;
}
