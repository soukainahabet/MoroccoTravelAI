import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Weather } from '../../../core/api/weather';
import { GeoResult, GeolocationService } from '../../../core/geo/geolocation.service';
import { environment } from '../../../../environments/environment';
import { formatMoroccoTime, LocalWeather } from './local-weather';

const WEATHER_URL = `${environment.apiBaseUrl}/weather`;
const MARRAKECH: GeoResult = { status: 'success', position: { latitude: 31.63, longitude: -7.99 } };

function weather(overrides: Partial<Weather> = {}): Weather {
  return {
    destinationId: null,
    destinationName: null,
    latitude: 31.63,
    longitude: -7.99,
    timezone: 'Africa/Casablanca',
    current: { time: '2026-12-20T13:00', temperature: 19.4, windSpeed: 12.3, weatherCode: 0 },
    daily: [
      { date: '2026-12-20', temperatureMax: 21, temperatureMin: 8.6, precipitationProbabilityMax: 5, weatherCode: 0 },
      { date: '2026-12-21', temperatureMax: 18, temperatureMin: 7, precipitationProbabilityMax: 80, weatherCode: 61 },
      { date: '2026-12-22', temperatureMax: 17, temperatureMin: 6, precipitationProbabilityMax: 20, weatherCode: 3 },
      { date: '2026-12-23', temperatureMax: 19, temperatureMin: 7, precipitationProbabilityMax: 0, weatherCode: 1 },
      { date: '2026-12-24', temperatureMax: 20, temperatureMin: 8, precipitationProbabilityMax: 0, weatherCode: 0 },
    ],
    source: 'Open-Meteo',
    fetchedAt: '2026-12-20T12:05:00Z',
    ...overrides,
  };
}

describe('LocalWeather', () => {
  let fixture: ComponentFixture<LocalWeather>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let currentPosition: ReturnType<typeof vi.fn<() => Promise<GeoResult>>>;

  beforeEach(async () => {
    currentPosition = vi.fn<() => Promise<GeoResult>>().mockResolvedValue(MARRAKECH);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: GeolocationService, useValue: { currentPosition } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LocalWeather);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const text = () => element.textContent!.replace(/\s+/g, ' ').trim();
  const button = (label: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
  /** `show()` chains promises that `whenStable()` does not track: let them settle, then render. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
  };
  const click = async (label: string) => {
    const target = button(label);
    expect(target, label).toBeTruthy();
    target!.click();
    await settle();
  };
  const weatherRequest = () => http.expectOne((req) => req.url === WEATHER_URL);

  it('asks nothing before the click: no GPS request, no weather call', () => {
    expect(currentPosition).not.toHaveBeenCalled();
    http.expectNone(() => true);
    expect(button('Afficher la météo autour de moi')).toBeTruthy();
    expect(text()).toContain('ni enregistrée ni conservée');
  });

  it('locates, then loads and shows the weather of the position', async () => {
    let answer!: (result: GeoResult) => void;
    currentPosition.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    button('Afficher la météo autour de moi')!.click();
    await settle();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Localisation en cours');
    http.expectNone(() => true); // no weather call before the position is known

    answer(MARRAKECH);
    await settle();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Chargement de la météo');

    const request = weatherRequest();
    expect(request.request.params.get('latitude')).toBe('31.63');
    expect(request.request.params.get('longitude')).toBe('-7.99');
    request.flush(weather());
    await settle();

    expect(text()).toContain('19°');
    expect(text()).toContain('Ciel dégagé');
    expect(text()).toContain('Aujourd’hui : 21° / 9°');
    expect(text()).toContain('pluie 5 %');
    expect(text()).toContain('vent 12 km/h');
    expect(text()).toContain('Source : Open-Meteo');
    expect(text()).toContain('mis à jour à 13:05 (heure du Maroc)');
    expect(element.querySelectorAll('mt-weather-icon').length).toBe(4);
    const days = element.querySelectorAll('ul[aria-label="Prévisions des prochains jours"] li');
    expect(days).toHaveLength(3);
    expect(days[0].textContent).toContain('Pluie');
    expect(currentPosition).toHaveBeenCalledTimes(1);
  });

  it('says so when the provider gives no current conditions, without inventing any', async () => {
    await click('Afficher la météo autour de moi');
    weatherRequest().flush(weather({ current: null, daily: [] }));
    await settle();
    expect(text()).toContain('Conditions actuelles non communiquées');
    expect(text()).not.toMatch(/\d+°/);
  });

  it('respects a refusal: explanation, no retry button, no weather call', async () => {
    currentPosition.mockResolvedValue({ status: 'error', reason: 'denied' });
    await click('Afficher la météo autour de moi');

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Vous avez refusé l’accès à votre position');
    expect(button('Réessayer')).toBeUndefined();
    expect(button('Afficher la météo autour de moi')).toBeUndefined();
    expect(currentPosition).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unsupported', 'ne permet pas la géolocalisation'],
    ['insecure', 'connexion sécurisée (HTTPS)'],
  ] as const)('explains a %s browser without offering a retry', async (reason, message) => {
    currentPosition.mockResolvedValue({ status: 'error', reason });
    await click('Afficher la météo autour de moi');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(message);
    expect(button('Réessayer')).toBeUndefined();
  });

  it.each([
    ['unavailable', 'momentanément indisponible'],
    ['timeout', 'trop de temps'],
  ] as const)('offers a retry when the position is %s', async (reason, message) => {
    currentPosition.mockResolvedValueOnce({ status: 'error', reason });
    await click('Afficher la météo autour de moi');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(message);

    await click('Réessayer');
    weatherRequest().flush(weather());
    await settle();
    expect(text()).toContain('Ciel dégagé');
    expect(currentPosition).toHaveBeenCalledTimes(2);
  });

  it('shows a 503 from the weather API and retries on demand', async () => {
    await click('Afficher la météo autour de moi');
    weatherRequest().flush({ status: 503, message: 'Service météo momentanément indisponible' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Le service météo est momentanément indisponible');
    expect(text()).not.toMatch(/\d+°/);

    await click('Réessayer');
    weatherRequest().flush(weather());
    await settle();
    expect(text()).toContain('19°');
  });

  it('shows the server message for a position outside Morocco, without retry', async () => {
    await click('Afficher la météo autour de moi');
    weatherRequest().flush(
      { status: 400, message: 'Météo locale disponible uniquement pour une position au Maroc' },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('uniquement pour une position au Maroc');
    expect(button('Réessayer')).toBeUndefined();
  });

  it.each([404, 401, 403])('explains a %i (endpoint not exposed by the running server) and allows a retry', async (status) => {
    await click('Afficher la météo autour de moi');
    weatherRequest().flush(
      { status, message: status === 404 ? 'Ressource introuvable' : 'Authentification requise' },
      { status, statusText: 'Error' },
    );
    await settle();
    const alert = element.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alert).toContain(`La météo locale n’est pas disponible sur le serveur pour le moment (erreur ${status})`);
    expect(alert).not.toContain('Ressource introuvable');
    expect(button('Réessayer')).toBeTruthy();
  });

  it('shows the server message for an unexpected 500', async () => {
    await click('Afficher la météo autour de moi');
    weatherRequest().flush({ status: 500, message: 'Une erreur interne est survenue' }, { status: 500, statusText: 'Error' });
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Une erreur interne est survenue');
  });

  it('retries after a network error', async () => {
    await click('Afficher la météo autour de moi');
    weatherRequest().error(new ProgressEvent('error'));
    await settle();
    expect(element.querySelector('[role="alert"]')).toBeTruthy();
    expect(button('Réessayer')).toBeTruthy();
  });

  it('ignores clicks while a request is in progress', async () => {
    currentPosition.mockReturnValue(new Promise(() => undefined));
    const component = fixture.componentInstance;
    void component.show();
    void component.show();
    await fixture.whenStable();
    expect(currentPosition).toHaveBeenCalledTimes(1);
  });

  it('stores nothing in the browser', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    await click('Afficher la météo autour de moi');
    weatherRequest().flush(weather());
    await settle();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('formats the update time in Morocco local time', () => {
    expect(formatMoroccoTime('2026-12-20T12:05:00Z')).toBe('13:05');
    expect(formatMoroccoTime('pas une date')).toBe('');
  });
});
