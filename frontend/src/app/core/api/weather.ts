/**
 * `GET /api/destinations/{id}/weather` and `GET /api/weather` (`WeatherResponse` record): Open-Meteo data relayed by
 * the backend.
 */
export interface Weather {
  /** Null for the weather around a position (`GET /api/weather`). */
  destinationId: number | null;
  destinationName: string | null;
  /** For a position: rounded to 0.01°. */
  latitude: number;
  longitude: number;
  /** IANA time zone of the destination. */
  timezone: string;
  current: CurrentWeather | null;
  daily: DailyForecast[];
  source: string;
  /** ISO-8601 instant. */
  fetchedAt: string;
}

export interface CurrentWeather {
  /** Local time of the destination, `yyyy-MM-ddTHH:mm`. */
  time: string;
  /** °C */
  temperature: number | null;
  /** km/h */
  windSpeed: number | null;
  /** WMO weather interpretation code. */
  weatherCode: number | null;
}

export interface DailyForecast {
  /** `yyyy-MM-dd` */
  date: string;
  temperatureMax: number | null;
  temperatureMin: number | null;
  /** % */
  precipitationProbabilityMax: number | null;
  weatherCode: number | null;
}
