/** Pure formatting helpers of the destination detail page (French locale). */

export type WeatherIcon = 'sun' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export interface WeatherInfo {
  readonly label: string;
  readonly icon: WeatherIcon;
}

/** WMO weather interpretation codes, as returned by Open-Meteo. */
export function weatherInfo(code: number | null | undefined): WeatherInfo {
  if (code === null || code === undefined) return { label: 'Conditions inconnues', icon: 'cloud' };
  if (code === 0) return { label: 'Ciel dégagé', icon: 'sun' };
  if (code === 1) return { label: 'Plutôt ensoleillé', icon: 'partly' };
  if (code === 2) return { label: 'Partiellement nuageux', icon: 'partly' };
  if (code === 3) return { label: 'Couvert', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Brouillard', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Bruine', icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Pluie', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Neige', icon: 'snow' };
  if (code >= 95 && code <= 99) return { label: 'Orage', icon: 'storm' };
  return { label: 'Conditions variables', icon: 'cloud' };
}

/** `yyyy-MM-dd` read as a calendar day (never shifted by the browser's time zone). */
function calendarDay(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

/** "lun. 21" */
export function formatForecastDay(isoDate: string): string {
  const day = calendarDay(isoDate);
  return day ? new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' }).format(day) : isoDate;
}

/** "21 décembre 2026" from an ISO instant. */
export function formatLongDate(isoInstant: string): string {
  const date = new Date(isoInstant);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/** "18°" */
export function formatTemperature(value: number | null | undefined): string {
  return value === null || value === undefined ? '–' : `${Math.round(value)}°`;
}

/** "1 200 MAD" (prices are in Moroccan dirhams). */
export function formatPrice(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value);
  return `${amount} MAD`;
}

/** "45 min", "2 h", "1 h 30" */
export function formatDuration(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}

/** "4,3" */
export function formatRating(value: number | null | undefined): string {
  return value === null || value === undefined
    ? '–'
    : new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

/** Route parameter → positive integer id, or null (then no request is sent). */
export function parseDestinationId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,15}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** OpenStreetMap link centred on coordinates. */
export function mapLink(latitude: number, longitude: number): string {
  const lat = latitude.toFixed(5);
  const lon = longitude.toFixed(5);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}`;
}
