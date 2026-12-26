/** Display helpers specific to accommodations (generic ones live in the destination detail `detail-format.ts`). */

/** `HH:mm[:ss]` from the API → "14 h" or "11 h 30"; null when missing or malformed. */
export function formatTime(value: string | null | undefined): string | null {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value ?? '');
  if (!match) {
    return null;
  }
  const [hours, minutes] = [Number(match[1]), match[2]];
  if (hours > 23 || Number(minutes) > 59) {
    return null;
  }
  return minutes === '00' ? `${hours} h` : `${hours} h ${minutes}`;
}

/** Accessible wording of a star rating: "3 étoiles", "1 étoile"; null when unrated. */
export function starsLabel(stars: number | null | undefined): string | null {
  if (!stars || stars < 1) {
    return null;
  }
  return stars === 1 ? '1 étoile' : `${stars} étoiles`;
}
