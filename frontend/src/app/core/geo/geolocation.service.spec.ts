import { TestBed } from '@angular/core/testing';

import {
  GEOLOCATION_ENVIRONMENT,
  GEOLOCATION_OPTIONS,
  GeolocationEnvironment,
  GeolocationService,
  roundCoordinate,
} from './geolocation.service';

type Success = PositionCallback;
type Failure = PositionErrorCallback;

/** Fake `navigator.geolocation`: records each request and lets the test answer it. */
function fakeGeolocation() {
  const calls: { success: Success; failure: Failure; options?: PositionOptions }[] = [];
  return {
    calls,
    api: {
      getCurrentPosition: vi.fn((success: Success, failure?: Failure | null, options?: PositionOptions) => {
        calls.push({ success, failure: failure!, options });
      }),
    },
    succeed(latitude: number, longitude: number) {
      calls.at(-1)!.success({ coords: { latitude, longitude } } as GeolocationPosition);
    },
    fail(code: number) {
      calls.at(-1)!.failure({ code } as GeolocationPositionError);
    },
  };
}

function setUp(env: Partial<GeolocationEnvironment>): GeolocationService {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: GEOLOCATION_ENVIRONMENT,
        useValue: { geolocation: undefined, secureContext: true, permissions: undefined, ...env },
      },
    ],
  });
  return TestBed.inject(GeolocationService);
}

describe('GeolocationService', () => {
  it('reports a browser without geolocation API', async () => {
    const service = setUp({ geolocation: undefined });
    expect(service.supportIssue()).toBe('unsupported');
    expect(await service.currentPosition()).toEqual({ status: 'error', reason: 'unsupported' });
  });

  it('refuses to ask for the position outside a secure context', async () => {
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api, secureContext: false });
    expect(await service.currentPosition()).toEqual({ status: 'error', reason: 'insecure' });
    expect(geo.api.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('does not touch the browser API until a position is requested', () => {
    const geo = fakeGeolocation();
    const query = vi.fn();
    setUp({ geolocation: geo.api, permissions: { query } });
    expect(geo.api.getCurrentPosition).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it('reads the position once, with the agreed options, and rounds it to 0.01°', async () => {
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api });
    const result = service.currentPosition();
    await vi.waitFor(() => expect(geo.calls).toHaveLength(1));
    geo.succeed(31.625849, -7.989137);

    expect(await result).toEqual({ status: 'success', position: { latitude: 31.63, longitude: -7.99 } });
    expect(geo.calls[0].options).toEqual({ enableHighAccuracy: false, maximumAge: 600000, timeout: 10000 });
    expect(GEOLOCATION_OPTIONS).toEqual(geo.calls[0].options);
  });

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ] as const)('maps error code %i to %s', async (code, reason) => {
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api });
    const result = service.currentPosition();
    await vi.waitFor(() => expect(geo.calls).toHaveLength(1));
    geo.fail(code);
    expect(await result).toEqual({ status: 'error', reason });
  });

  it('does not ask again when the permission is already denied', async () => {
    const geo = fakeGeolocation();
    const service = setUp({
      geolocation: geo.api,
      permissions: { query: vi.fn().mockResolvedValue({ state: 'denied' }) },
    });
    expect(await service.currentPosition()).toEqual({ status: 'error', reason: 'denied' });
    expect(geo.api.getCurrentPosition).not.toHaveBeenCalled();
  });

  it.each([
    ['granted', { query: vi.fn().mockResolvedValue({ state: 'granted' }) }],
    ['prompt', { query: vi.fn().mockResolvedValue({ state: 'prompt' }) }],
    ['a failing Permissions API', { query: vi.fn().mockRejectedValue(new TypeError('unsupported name')) }],
    ['no Permissions API', undefined],
  ])('still requests the position with %s', async (_label, permissions) => {
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api, permissions });
    const result = service.currentPosition();
    await vi.waitFor(() => expect(geo.calls).toHaveLength(1));
    geo.succeed(33.5731, -7.5898);
    expect(await result).toEqual({ status: 'success', position: { latitude: 33.57, longitude: -7.59 } });
  });

  it('treats a throwing browser API as an unavailable position', async () => {
    const service = setUp({
      geolocation: {
        getCurrentPosition: () => {
          throw new Error('boom');
        },
      },
    });
    expect(await service.currentPosition()).toEqual({ status: 'error', reason: 'unavailable' });
  });

  it('never stores the position', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api });
    const result = service.currentPosition();
    await vi.waitFor(() => expect(geo.calls).toHaveLength(1));
    geo.succeed(31.63, -7.99);
    await result;
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('keeps three decimals when asked (nearby places), never the exact position', async () => {
    const geo = fakeGeolocation();
    const service = setUp({ geolocation: geo.api });
    const result = service.currentPosition(3);
    await vi.waitFor(() => expect(geo.calls).toHaveLength(1));
    geo.succeed(31.625849, -7.989137);
    expect(await result).toEqual({ status: 'success', position: { latitude: 31.626, longitude: -7.989 } });
  });

  it('rounds coordinates to three decimals on request', () => {
    expect(roundCoordinate(31.625849, 3)).toBe(31.626);
    expect(roundCoordinate(-7.989137, 3)).toBe(-7.989);
  });

  it('rounds coordinates to two decimals', () => {
    expect(roundCoordinate(31.625849)).toBe(31.63);
    expect(roundCoordinate(-7.989137)).toBe(-7.99);
    expect(roundCoordinate(35.0)).toBe(35);
  });
});
