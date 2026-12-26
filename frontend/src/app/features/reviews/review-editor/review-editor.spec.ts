import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { authResponse } from '../../../core/auth/auth.testing';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { review, targetSummary } from '../../reservations/reservation.testing';
import { ReviewEditor } from './review-editor';

const API = environment.apiBaseUrl;
const REVIEWS = `${API}/reviews`;
const MINE = `${API}/users/me/reviews`;

const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);
const apiError = (status: number, message: string, fieldErrors?: Record<string, string>) => ({
  status, message, fieldErrors, timestamp: '', error: '', path: '',
});

describe('ReviewEditor', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ReviewEditor>;
  let changes: number;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => fixture.whenStable();
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label));
  const rate = (value: number) => {
    const radio = el().querySelectorAll<HTMLInputElement>('input[name="rating"]')[value - 1];
    radio.click();
  };
  const comment = (value: string) => {
    const area = el().querySelector<HTMLTextAreaElement>('#review-comment')!;
    area.value = value;
    area.dispatchEvent(new Event('input'));
  };
  const create = async (kind: 'destination' | 'listing', id: number) => {
    fixture = TestBed.createComponent(ReviewEditor);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('targetId', id);
    fixture.componentRef.setInput('targetName', 'Chefchaouen');
    changes = 0;
    fixture.componentInstance.changed.subscribe(() => changes++);
    await stable();
  };
  const signIn = async () => {
    const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
    http.expectOne(`${API}/auth/login`).flush(authResponse());
    await done;
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('invites a visitor to sign in, without calling the API', async () => {
    await create('destination', 3);
    const link = el().querySelector<HTMLAnchorElement>('a[href^="/auth/login"]')!;
    expect(link.textContent).toContain('Se connecter pour donner son avis');
    expect(link.getAttribute('href')).toContain('returnUrl=');
  });

  it('publishes a review after checking the rating and the comment length', async () => {
    await signIn();
    await create('destination', 3);
    flush(http.expectOne((r) => r.url === MINE), page([review(1, targetSummary('ACCOMMODATION', 3))], 0, 1, 100));
    await stable();
    expect(text()).toContain('Vous n’avez pas encore donné votre avis sur Chefchaouen.');

    button('Donner mon avis')!.click();
    await stable();
    button('Publier mon avis')!.click();
    await stable();
    expect(el().querySelector('#review-rating-error')?.textContent).toContain('Choisissez une note');

    rate(5);
    comment('x'.repeat(2001));
    await stable();
    button('Publier mon avis')!.click();
    await stable();
    expect(el().querySelector('#review-comment-error')?.textContent).toContain('2000 caractères');
    http.expectNone(REVIEWS);

    comment('  Une ville magnifique.  ');
    await stable();
    button('Publier mon avis')!.click();
    const req = http.expectOne({ method: 'POST', url: REVIEWS });
    expect(req.request.body).toEqual({ destinationId: 3, rating: 5, comment: 'Une ville magnifique.' });
    flush(req, review(9, targetSummary('DESTINATION', 3), { rating: 5, comment: 'Une ville magnifique.' }));
    await stable();

    expect(text()).toContain('Merci ! Votre avis est publié.');
    expect(text()).toContain('Une ville magnifique.');
    expect(changes).toBe(1);
  });

  it('edits and deletes the own review, with confirmation', async () => {
    await signIn();
    await create('listing', 8);
    flush(http.expectOne((r) => r.url === MINE), page([review(4, targetSummary('RESTAURANT', 8), { rating: 3, comment: 'Correct.' })], 0, 1, 100));
    await stable();
    expect(text()).toContain('Correct.');

    button('Modifier mon avis')!.click();
    await stable();
    expect(el().querySelector<HTMLTextAreaElement>('#review-comment')?.value).toBe('Correct.');
    rate(4);
    comment('');
    await stable();
    button('Enregistrer')!.click();
    const update = http.expectOne({ method: 'PUT', url: `${REVIEWS}/4` });
    expect(update.request.body).toEqual({ rating: 4, comment: null });
    flush(update, review(4, targetSummary('RESTAURANT', 8), { rating: 4, comment: null }));
    await stable();
    expect(text()).toContain('Votre avis a été modifié.');

    button('Supprimer')!.click();
    await stable();
    expect(el().querySelector('[role="alertdialog"]')?.textContent).toContain('Supprimer définitivement');
    button('Oui, supprimer')!.click();
    http.expectOne({ method: 'DELETE', url: `${REVIEWS}/4` }).flush(null);
    await stable();
    expect(text()).toContain('Votre avis a été supprimé.');
    expect(button('Donner mon avis')).toBeTruthy();
    expect(changes).toBe(2);
  });

  it('keeps a hidden review editable but not deletable, and handles server refusals', async () => {
    await signIn();
    await create('listing', 8);
    flush(http.expectOne((r) => r.url === MINE), page([review(4, targetSummary('EVENT', 8), { status: 'HIDDEN' })], 0, 1, 100));
    await stable();

    expect(text()).toContain('Masqué par la modération.');
    expect(button('Supprimer')).toBeUndefined();

    button('Modifier mon avis')!.click();
    await stable();
    button('Enregistrer')!.click();
    http.expectOne(`${REVIEWS}/4`).flush(apiError(400, 'Les données envoyées sont invalides', { comment: 'Le commentaire ne doit pas dépasser 2000 caractères' }), { status: 400, statusText: 'Bad Request' });
    await stable();
    expect(el().querySelector('#review-comment-error')?.textContent).toContain('ne doit pas dépasser 2000');
  });

  it('shows the existing review when the server reports a duplicate (409)', async () => {
    await signIn();
    await create('destination', 3);
    flush(http.expectOne((r) => r.url === MINE), page([], 0, 0, 100));
    await stable();

    button('Donner mon avis')!.click();
    await stable();
    rate(2);
    await stable();
    button('Publier mon avis')!.click();
    http.expectOne({ method: 'POST', url: REVIEWS }).flush(apiError(409, 'Vous avez déjà publié un avis sur cet élément : modifiez-le'), { status: 409, statusText: 'Conflict' });
    flush(http.expectOne((r) => r.url === MINE), page([review(6, targetSummary('DESTINATION', 3), { comment: 'Écrit ailleurs' })], 0, 1, 100));
    await stable();

    expect(text()).toContain('Vous avez déjà publié un avis');
    expect(text()).toContain('Écrit ailleurs');
    expect(button('Modifier mon avis')).toBeTruthy();
  });
});
