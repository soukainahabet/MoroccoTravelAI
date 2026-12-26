import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { LandmarkRecognition } from '../../../core/api/vision';
import LandmarkPage, { imageProblem } from './landmark-page';

const URL_API = `${environment.apiBaseUrl}/vision/landmarks`;

const photo = (name = 'koutoubia.jpg', type = 'image/jpeg', size = 3) =>
  new File([new Uint8Array(size)], name, { type });

const recognized = (overrides: Partial<LandmarkRecognition> = {}): LandmarkRecognition => ({
  status: 'RECOGNIZED',
  name: 'Mosquée Koutoubia',
  city: 'Marrakech',
  confidence: 0.92,
  description: 'Grande mosquée du XIIe siècle.',
  catalogMatch: { listingId: 10, name: 'Mosquée Koutoubia', destinationId: 1, destinationName: 'Marrakech' },
  provider: 'Google Gemini',
  model: 'gemini-test',
  ...overrides,
});

describe('imageProblem', () => {
  it('accepts JPEG, PNG and WebP up to 5 MB', () => {
    expect(imageProblem(photo('a.jpg', 'image/jpeg'))).toBeNull();
    expect(imageProblem(photo('a.png', 'image/png'))).toBeNull();
    expect(imageProblem(photo('a.webp', 'image/webp', 5 * 1024 * 1024))).toBeNull();
  });

  it('rejects other formats, empty and oversized files', () => {
    expect(imageProblem(photo('a.gif', 'image/gif'))).toContain('JPEG, PNG ou WebP');
    expect(imageProblem(photo('a.pdf', 'application/pdf'))).toContain('JPEG, PNG ou WebP');
    expect(imageProblem(photo('a.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1))).toContain('5 Mo');
    expect(imageProblem(photo('a.jpg', 'image/jpeg', 0))).toContain('vide');
  });
});

describe('LandmarkPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let page: LandmarkPage;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = async () => {
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
  };
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label));
  const flush = (req: TestRequest, body: unknown, init?: { status: number; statusText: string }) =>
    req.flush(body as Parameters<TestRequest['flush']>[0], init);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'landmarks', component: LandmarkPage }])],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = await harness.navigateByUrl('/landmarks', LandmarkPage);
    await stable();
  });

  afterEach(() => http.verify());

  it('starts empty: file input restricted to images, analyse disabled', () => {
    const input = el().querySelector<HTMLInputElement>('#landmark-image')!;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('image/jpeg,image/png,image/webp');
    expect(button('Analyser la photo')!.disabled).toBe(true);
    expect(text()).toContain('le résultat s’affichera ici');
    expect(text()).toContain('ne la conserve pas');
  });

  it('refuses a wrong file locally, without calling the API', async () => {
    page.select(photo('doc.pdf', 'application/pdf'));
    await stable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain('JPEG, PNG ou WebP');
    expect(button('Analyser la photo')!.disabled).toBe(true);
    http.expectNone(URL_API);
  });

  it('recognizes a landmark and links to its catalog page', async () => {
    page.select(photo());
    await stable();
    expect(text()).toContain('koutoubia.jpg');

    button('Analyser la photo')!.click();
    await stable();
    expect(text()).toContain('Analyse de la photo par l’IA');
    expect(button('Analyse en cours')!.disabled).toBe(true);
    const req = http.expectOne(URL_API);
    expect((req.request.body as FormData).get('image')).toBeInstanceOf(File);
    flush(req, recognized());
    await stable();

    expect(text()).toContain('Monument identifié');
    expect(text()).toContain('Mosquée Koutoubia');
    expect(text()).toContain('Confiance de l’IA : 92 %');
    expect(text()).toContain('Grande mosquée du XIIe siècle.');
    const link = el().querySelector<HTMLAnchorElement>('a[href="/catalog/activities/10"]');
    expect(link?.textContent).toContain('Voir la fiche « Mosquée Koutoubia »');
    expect(text()).toContain('Google Gemini (gemini-test)');
  });

  it('says when the recognized landmark has no catalog page', async () => {
    page.select(photo());
    await stable();
    button('Analyser la photo')!.click();
    await stable();
    flush(http.expectOne(URL_API), recognized({ catalogMatch: null }));
    await stable();

    expect(text()).toContain('pas encore de fiche dans notre catalogue');
    expect(el().querySelector('a[href^="/catalog/activities"]')).toBeNull();
  });

  it('shows the empty result with advice when the landmark is unknown', async () => {
    page.select(photo());
    await stable();
    button('Analyser la photo')!.click();
    await stable();
    flush(http.expectOne(URL_API), recognized({ status: 'UNKNOWN', name: null, city: null, description: null, catalogMatch: null, confidence: 0.3 }));
    await stable();

    expect(text()).toContain('Monument non identifié');
    expect(text()).toContain('Cadrez le monument entier');
  });

  it('shows the server message on error (quota, AI unavailable) and retries', async () => {
    page.select(photo());
    await stable();
    button('Analyser la photo')!.click();
    await stable();
    flush(
      http.expectOne(URL_API),
      { timestamp: '', status: 429, error: '', message: 'Limite atteinte : 20 reconnaissances de monument au plus.', path: '' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await stable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Limite atteinte');
    button('Réessayer')!.click();
    await stable();
    flush(http.expectOne(URL_API), recognized());
    await stable();
    expect(text()).toContain('Monument identifié');
  });

  it('clears the result when another photo is chosen', async () => {
    page.select(photo());
    await stable();
    button('Analyser la photo')!.click();
    await stable();
    flush(http.expectOne(URL_API), recognized());
    await stable();

    button('Changer de photo')!.click();
    await stable();

    expect(text()).toContain('le résultat s’affichera ici');
    expect(button('Analyser la photo')!.disabled).toBe(true);
  });
});
