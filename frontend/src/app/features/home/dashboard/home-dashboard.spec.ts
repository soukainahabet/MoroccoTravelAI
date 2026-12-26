import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Routes } from '@angular/router';

import { User } from '../../../core/api/auth';
import { TravelEvent } from '../../../core/api/listing';
import { PageResponse } from '../../../core/api/page';
import { AuthService } from '../../../core/auth/auth.service';
import { user } from '../../../core/auth/auth.testing';
import { CLOCK } from '../../../core/time/clock';
import { environment } from '../../../../environments/environment';
import { routes } from '../../../app.routes';
import { HomeDashboard, QUICK_ACCESS } from './home-dashboard';

const EVENTS_URL = `${environment.apiBaseUrl}/events`;

function event(id: number, name: string, city: string, startDate: string, endDate: string): TravelEvent {
  return {
    id,
    name,
    destination: { id: 1, name: city, city, region: 'Région' },
    description: '',
    address: null,
    latitude: null,
    longitude: null,
    imageUrl: null,
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    eventCategory: 'FESTIVAL',
    startDate,
    endDate,
    startTime: null,
    price: null,
  };
}

function page(content: TravelEvent[]): PageResponse<TravelEvent> {
  return { content, number: 0, size: 4, totalElements: content.length, totalPages: 1, first: true, last: true };
}

/** True when `segments` match a declared route path, following `children` and `loadChildren` (no guard runs). */
async function isDeclared(segments: string[], table: Routes): Promise<boolean> {
  for (const route of table) {
    const parts = (route.path ?? '').split('/').filter(Boolean);
    const matches = parts.every((part, i) => part.startsWith(':') || part === segments[i]);
    if (!matches || parts.length > segments.length) continue;
    const rest = segments.slice(parts.length);
    if (rest.length === 0 && (route.component || route.loadComponent || route.loadChildren || route.redirectTo !== undefined)) {
      if (!route.loadChildren && !route.children) return true;
    }
    let children = route.children ?? [];
    if (route.loadChildren) {
      const loaded = (await route.loadChildren()) as Routes | { default: Routes };
      children = Array.isArray(loaded) ? loaded : loaded.default;
    }
    if (children.length > 0 && (await isDeclared(rest, children))) return true;
  }
  return false;
}

describe('HomeDashboard', () => {
  let fixture: ComponentFixture<HomeDashboard>;
  let element: HTMLElement;
  let http: HttpTestingController;
  const currentUser = signal<User | null>(null);

  async function create(now: string, signedIn: User | null = null): Promise<void> {
    currentUser.set(signedIn);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CLOCK, useValue: () => new Date(now) },
        {
          provide: AuthService,
          useValue: { user: currentUser.asReadonly(), isAuthenticated: () => currentUser() !== null },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HomeDashboard);
    element = fixture.nativeElement;
    await fixture.whenStable();
  }

  const title = () => element.querySelector('#home-dashboard-title')!.textContent!.trim();
  const eventsRequest = () => http.expectOne((req) => req.url === EVENTS_URL);
  const flush = async (body: PageResponse<TravelEvent>) => {
    eventsRequest().flush(body);
    await fixture.whenStable();
  };
  const eventsSection = () => element.querySelector<HTMLElement>('section[aria-labelledby="home-events-title"]')!;
  const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  afterEach(() => http.verify());

  it('greets a visitor neutrally, in Morocco local time', async () => {
    await create('2026-12-20T08:00:00+01:00');
    expect(title()).toBe('Bonjour');
    expect(text(element)).toContain('Bienvenue sur MoroccoTravelAI');
    eventsRequest().flush(page([]));
  });

  it('greets a signed-in user by first name', async () => {
    await create('2026-12-20T19:30:00+01:00', user({ firstName: 'Amal' }));
    expect(title()).toBe('Bonsoir Amal');
    expect(text(element)).toContain('Content de vous revoir');
    eventsRequest().flush(page([]));
  });

  it.each([
    ['04:59', 'Bonsoir'],
    ['05:00', 'Bonjour'],
    ['11:59', 'Bonjour'],
    ['12:00', 'Bon après-midi'],
    ['17:59', 'Bon après-midi'],
    ['18:00', 'Bonsoir'],
  ])('shows the greeting of %s Morocco time', async (time, word) => {
    await create(`2026-12-20T${time}:00+01:00`);
    expect(title()).toBe(word);
    eventsRequest().flush(page([]));
  });

  it('offers quick access to existing routes, flagging those that need a sign-in', async () => {
    await create('2026-12-20T10:00:00+01:00');
    const links = [...element.querySelectorAll<HTMLAnchorElement>('nav[aria-labelledby="home-quick-access-title"] a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/planner/new',
      '/assistant',
      '/destinations',
      '/catalog/activities',
      '/nearby',
      '/map',
    ]);
    expect(links.filter((a) => a.textContent!.includes('Connexion requise'))).toHaveLength(2);
    eventsRequest().flush(page([]));
  });

  it('only links to routes declared in the application (lazy feature routes included)', async () => {
    await create('2026-12-20T10:00:00+01:00');
    eventsRequest().flush(page([]));
    for (const { path } of QUICK_ACCESS) {
      expect(await isDeclared(path.split('/').filter(Boolean), routes), path).toBe(true);
    }
    expect(await isDeclared(['inconnu'], routes)).toBe(false);
    expect(await isDeclared(['catalog', 'taxis'], routes)).toBe(false);
  });

  it('requests the next 30 days of active events from today in Morocco, sorted by start date', async () => {
    // 23:30 UTC on 31 December is already 1 January 2027 in Casablanca (UTC+1).
    await create('2026-12-31T23:30:00Z');
    const request = eventsRequest();
    expect(request.request.method).toBe('GET');
    const params = request.request.params;
    expect(params.get('from')).toBe('2027-01-01');
    expect(params.get('to')).toBe('2027-01-31');
    expect(params.get('status')).toBe('ACTIVE');
    expect(params.get('sort')).toBe('startDate,asc');
    expect(params.get('size')).toBe('4');
    expect(params.get('page')).toBe('0');
    request.flush(page([]));
  });

  it('shows a loading state, then the events with name, city and period', async () => {
    await create('2026-12-20T10:00:00+01:00');
    expect(eventsSection().querySelector('[role="status"]')?.textContent).toContain('Chargement');

    await flush(
      page([
        event(1, 'Festival des musiques sacrées', 'Fès', '2026-12-22', '2026-12-28'),
        event(2, 'Moussem de Tan-Tan', 'Tan-Tan', '2027-01-05', '2027-01-05'),
      ]),
    );

    const items = [...eventsSection().querySelectorAll('li')];
    expect(items).toHaveLength(2);
    expect(text(items[0])).toContain('Festival des musiques sacrées');
    expect(text(items[0])).toContain('Fès');
    expect(text(items[0])).toMatch(/du 22 déc\.? au 28 déc/);
    expect(items[0].querySelector('a')!.getAttribute('href')).toBe('/catalog/events/1');
    expect(text(items[1])).toContain('le 5 janvier 2027');
    expect(eventsSection().querySelector('a[href="/catalog/events"]')).toBeTruthy();
  });

  it('never shows more than four events', async () => {
    await create('2026-12-20T10:00:00+01:00');
    await flush(page([1, 2, 3, 4, 5].map((id) => event(id, `Événement ${id}`, 'Rabat', '2026-12-21', '2026-12-21'))));
    expect(eventsSection().querySelectorAll('li')).toHaveLength(4);
  });

  it('says when no event is published in the period', async () => {
    await create('2026-12-20T10:00:00+01:00');
    await flush(page([]));
    expect(text(eventsSection())).toContain('Aucun événement publié dans les 30 prochains jours');
    expect(eventsSection().querySelectorAll('li')).toHaveLength(0);
  });

  it('shows an error when the API fails', async () => {
    await create('2026-12-20T10:00:00+01:00');
    eventsRequest().flush(
      { status: 503, message: 'Service indisponible' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await fixture.whenStable();
    const alert = eventsSection().querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Impossible de charger les événements');
    expect(eventsSection().querySelectorAll('li')).toHaveLength(0);
  });
});
