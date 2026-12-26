import { inject, Injectable, InjectionToken } from '@angular/core';

/** Browser APIs used for geolocation, injectable so that the service is testable without a real browser. */
export interface GeolocationEnvironment {
  /** `navigator.geolocation`, undefined when the browser has no geolocation API. */
  readonly geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined;
  /** `window.isSecureContext`: browsers only expose the position over HTTPS (or on localhost). */
  readonly secureContext: boolean;
  /** `navigator.permissions`, optional: only used to avoid a pointless request when access is already denied. */
  readonly permissions: Pick<Permissions, 'query'> | undefined;
}

export const GEOLOCATION_ENVIRONMENT = new InjectionToken<GeolocationEnvironment>('GEOLOCATION_ENVIRONMENT', {
  providedIn: 'root',
  factory: () => ({
    geolocation: typeof navigator !== 'undefined' && 'geolocation' in navigator ? navigator.geolocation : undefined,
    secureContext: typeof window !== 'undefined' && window.isSecureContext,
    permissions: typeof navigator !== 'undefined' && 'permissions' in navigator ? navigator.permissions : undefined,
  }),
});

/** Rounded coordinates (0.01° ~1 km by default, 0.001° ~100 m for nearby places): never the exact position. */
export interface GeoPosition {
  readonly latitude: number;
  readonly longitude: number;
}

/** Why no position could be obtained. */
export type GeoErrorReason = 'unsupported' | 'insecure' | 'denied' | 'unavailable' | 'timeout';

export type GeoResult =
  | { readonly status: 'success'; readonly position: GeoPosition }
  | { readonly status: 'error'; readonly reason: GeoErrorReason };

/** Options of the single position reading: coarse position, at most 10 min old, answer within 10 s. */
export const GEOLOCATION_OPTIONS: PositionOptions = { enableHighAccuracy: false, maximumAge: 600_000, timeout: 10_000 };

/** Default precision (weather): 2 decimals. */
export const DEFAULT_POSITION_DECIMALS = 2;

export function roundCoordinate(value: number, decimals: number = DEFAULT_POSITION_DECIMALS): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * One-shot reading of the user's position. Call it only from an explicit user action (click): it may open the
 * browser's permission prompt. The position is rounded, returned, and never stored (no storage, no cache, no log).
 * Never rejects: every failure is a {@link GeoErrorReason}.
 */
@Injectable({ providedIn: 'root' })
export class GeolocationService {
  private readonly env = inject(GEOLOCATION_ENVIRONMENT);

  /** Whether a position can be requested at all in this browser (API present, secure context). */
  supportIssue(): 'unsupported' | 'insecure' | null {
    if (!this.env.geolocation) return 'unsupported';
    if (!this.env.secureContext) return 'insecure';
    return null;
  }

  /** @param decimals precision kept (2 for the weather, 3 for nearby places); the exact position is never returned. */
  async currentPosition(decimals: number = DEFAULT_POSITION_DECIMALS): Promise<GeoResult> {
    const issue = this.supportIssue();
    if (issue) return { status: 'error', reason: issue };
    if ((await this.permissionState()) === 'denied') return { status: 'error', reason: 'denied' };

    return new Promise<GeoResult>((resolve) => {
      try {
        this.env.geolocation!.getCurrentPosition(
          ({ coords }) =>
            resolve({
              status: 'success',
              position: {
                latitude: roundCoordinate(coords.latitude, decimals),
                longitude: roundCoordinate(coords.longitude, decimals),
              },
            }),
          (error) => resolve({ status: 'error', reason: reasonOf(error) }),
          GEOLOCATION_OPTIONS,
        );
      } catch {
        resolve({ status: 'error', reason: 'unavailable' });
      }
    });
  }

  /** Permission state when the Permissions API answers; `unknown` otherwise (the request then decides). */
  private async permissionState(): Promise<PermissionState | 'unknown'> {
    if (!this.env.permissions) return 'unknown';
    try {
      return (await this.env.permissions.query({ name: 'geolocation' })).state;
    } catch {
      return 'unknown';
    }
  }
}

/** `GeolocationPositionError` codes: 1 permission denied, 2 position unavailable, 3 timeout. */
function reasonOf(error: Pick<GeolocationPositionError, 'code'>): GeoErrorReason {
  switch (error.code) {
    case 1:
      return 'denied';
    case 3:
      return 'timeout';
    default:
      return 'unavailable';
  }
}
