import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Weather } from '../../../core/api/weather';
import { GeoErrorReason, GeolocationService } from '../../../core/geo/geolocation.service';
import { errorMessage } from '../../../core/http/api-error';
import { WeatherService } from '../../../core/weather/weather.service';
import {
  formatForecastDay,
  formatTemperature,
  weatherInfo,
} from '../../destinations/destination-detail/detail-format';
import { WeatherIcon } from '../../destinations/destination-detail/weather-icon';

/** Days of forecast shown after today. */
export const FORECAST_DAYS_SHOWN = 3;

export type LocalWeatherState =
  | { readonly status: 'idle' }
  | { readonly status: 'locating' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly weather: Weather }
  | { readonly status: 'geo-error'; readonly reason: GeoErrorReason }
  | { readonly status: 'weather-error'; readonly message: string; readonly retryable: boolean };

export const GEO_ERROR_MESSAGES: Readonly<Record<GeoErrorReason, string>> = {
  unsupported: 'Votre navigateur ne permet pas la géolocalisation : la météo locale ne peut pas être affichée.',
  insecure: 'La géolocalisation n’est disponible que sur une connexion sécurisée (HTTPS).',
  denied:
    'Vous avez refusé l’accès à votre position. Pour afficher la météo locale, autorisez la localisation de ce site dans les réglages de votre navigateur.',
  unavailable: 'Votre position est momentanément indisponible.',
  timeout: 'La localisation a pris trop de temps.',
};

/** A new attempt only makes sense when the failure may be temporary (never after a refusal). */
const RETRYABLE_GEO_ERRORS: ReadonlySet<GeoErrorReason> = new Set(['unavailable', 'timeout']);

const MOROCCO_TIME = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Casablanca',
  hour: '2-digit',
  minute: '2-digit',
});

/** "14:05" in Morocco local time, from an ISO instant. */
export function formatMoroccoTime(isoInstant: string): string {
  const date = new Date(isoInstant);
  return Number.isNaN(date.getTime()) ? '' : MOROCCO_TIME.format(date);
}

/**
 * Weather around the user, on request only: nothing is asked to the browser before the click. The position is
 * read once, rounded to 0.01°, sent to `GET /api/weather` and kept nowhere (component memory only).
 */
@Component({
  selector: 'mt-local-weather',
  imports: [DecimalPipe, WeatherIcon],
  templateUrl: './local-weather.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LocalWeather {
  private readonly geolocation = inject(GeolocationService);
  private readonly weatherApi = inject(WeatherService);

  protected readonly state = signal<LocalWeatherState>({ status: 'idle' });
  protected readonly geoMessages = GEO_ERROR_MESSAGES;
  protected readonly retryableGeo = RETRYABLE_GEO_ERRORS;
  protected readonly forecastDays = FORECAST_DAYS_SHOWN;
  protected readonly weatherInfo = weatherInfo;
  protected readonly formatTemperature = formatTemperature;
  protected readonly formatForecastDay = formatForecastDay;
  protected readonly formatMoroccoTime = formatMoroccoTime;

  /** Click handler of "Afficher la météo autour de moi" and "Réessayer". */
  async show(): Promise<void> {
    const status = this.state().status;
    if (status === 'locating' || status === 'loading') return;

    this.state.set({ status: 'locating' });
    const result = await this.geolocation.currentPosition();
    if (result.status === 'error') {
      this.state.set({ status: 'geo-error', reason: result.reason });
      return;
    }

    this.state.set({ status: 'loading' });
    try {
      const weather = await firstValueFrom(this.weatherApi.atPosition(result.position));
      this.state.set({ status: 'success', weather });
    } catch (error) {
      this.state.set({ status: 'weather-error', ...weatherError(error) });
    }
  }
}

function weatherError(error: unknown): { message: string; retryable: boolean } {
  const httpStatus = error instanceof HttpErrorResponse ? error.status : null;
  if (httpStatus === 400) {
    // e.g. "Météo locale disponible uniquement pour une position au Maroc": retrying would not change anything.
    return { message: errorMessage(error), retryable: false };
  }
  if (httpStatus === 503) {
    return { message: 'Le service météo est momentanément indisponible.', retryable: true };
  }
  return { message: errorMessage(error), retryable: true };
}
