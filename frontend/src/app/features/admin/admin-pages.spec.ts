import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Review } from '../../core/api/review';
import { authResponse, user } from '../../core/auth/auth.testing';
import { AuthService } from '../../core/auth/auth.service';
import { page } from '../catalog/accommodations/accommodation.testing';
import ReservationAdminDetail from './reservations/reservation-admin-detail';
import ReservationAdminList from './reservations/reservation-admin-list';
import ReviewModeration from './reviews/review-moderation';
import { apiError, dom, flush, reservation } from './shared/admin.testing';
import UserAdminDetail from './users/user-admin-detail';
import UserAdminList from './users/user-admin-list';

const API = environment.apiBaseUrl;

const review = (id: number, overrides: Partial<Review> = {}): Review => ({
  id,
  target: { type: 'DESTINATION', id: 1, name: 'Essaouira', city: 'Essaouira', region: null, imageUrl: null, destinationId: 1, latitude: null, longitude: null, price: null, priceUnit: null },
  authorName: 'Amal B.',
  rating: 4,
  comment: 'Très beau séjour',
  status: 'VISIBLE',
  mine: false,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

describe('Admin pages', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const { el, text, stable, button, type } = dom(() => harness);
  const dialogButton = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((b) => b.textContent?.trim() === label)!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'admin/users', component: UserAdminList },
            { path: 'admin/users/:id', component: UserAdminDetail },
            { path: 'admin/reviews', component: ReviewModeration },
            { path: 'admin/reservations', component: ReservationAdminList },
            { path: 'admin/reservations/:id', component: ReservationAdminDetail },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('users', () => {
    it('lists the accounts and marks the signed-in administrator', async () => {
      const auth = TestBed.inject(AuthService);
      const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
      http.expectOne(`${API}/auth/login`).flush(authResponse('a', 'r', { id: 1, roles: ['ADMIN'] }));
      await done;

      await harness.navigateByUrl('/admin/users');
      const req = http.expectOne((r) => r.url === `${API}/admin/users`);
      expect(req.request.params.toString()).toBe('page=0&size=20&sort=email,asc');
      flush(req, page([user({ id: 1, roles: ['USER', 'ADMIN'] }), user({ id: 2, email: 'b@example.ma', enabled: false })], 0, 2, 20));
      await stable();
      expect(text()).toContain('2 comptes');
      expect(text()).toContain('(vous)');
      expect(text()).toContain('Désactivé');
      expect(el().querySelector('a[href="/admin/users/2"]')).not.toBeNull();
    });

    it('changes the roles and shows the server refusal', async () => {
      await harness.navigateByUrl('/admin/users/2');
      flush(http.expectOne(`${API}/admin/users/2`), user({ id: 2, roles: ['USER'] }));
      await stable();
      const save = () => button('Enregistrer les rôles');
      expect(save().disabled).toBe(true);

      const admin = el().querySelector<HTMLInputElement>('input[data-role="ADMIN"]')!;
      admin.click();
      await stable();
      expect(save().disabled).toBe(false);
      save().click();
      await stable();
      const put = http.expectOne(`${API}/admin/users/2/roles`);
      expect(put.request.body).toEqual({ roles: ['USER', 'ADMIN'] });
      flush(put, apiError(422, 'Un administrateur ne peut pas retirer son propre rôle ADMIN'), { status: 422, statusText: 'Unprocessable' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('ne peut pas retirer son propre rôle ADMIN');

      // No role at all is refused before sending.
      el().querySelector<HTMLInputElement>('input[data-role="ADMIN"]')!.click();
      el().querySelector<HTMLInputElement>('input[data-role="USER"]')!.click();
      await stable();
      expect(text()).toContain('Au moins un rôle est obligatoire.');
      expect(save().disabled).toBe(true);
    });

    it('disables an account after confirmation, and reactivates it directly', async () => {
      await harness.navigateByUrl('/admin/users/2');
      flush(http.expectOne(`${API}/admin/users/2`), user({ id: 2 }));
      await stable();
      button('Désactiver le compte').click();
      await stable();
      expect(el().querySelector('[role="alertdialog"]')?.textContent).toContain('Désactiver ce compte ?');
      http.expectNone(`${API}/admin/users/2/status`);
      dialogButton('Désactiver').click();
      await stable();
      const disable = http.expectOne(`${API}/admin/users/2/status`);
      expect(disable.request.body).toEqual({ enabled: false });
      flush(disable, user({ id: 2, enabled: false }));
      await stable();
      expect(el().querySelector('[role="alertdialog"]')).toBeNull();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('Le compte a été désactivé.');

      button('Réactiver le compte').click();
      await stable();
      expect(http.expectOne(`${API}/admin/users/2/status`).request.body).toEqual({ enabled: true });
    });
  });

  describe('reviews', () => {
    it('filters by status, hides a review and deletes another after confirmation', async () => {
      await harness.navigateByUrl('/admin/reviews?status=VISIBLE');
      const list = http.expectOne((r) => r.url === `${API}/admin/reviews`);
      expect(list.request.params.toString()).toBe('status=VISIBLE&page=0&size=10&sort=createdAt,desc');
      flush(list, page([review(5)], 0, 1, 10));
      await stable();
      expect(text()).toContain('Très beau séjour');
      expect(el().querySelector('button[aria-pressed="true"]')?.textContent).toContain('Visibles');

      button('Masquer').click();
      await stable();
      const hide = http.expectOne(`${API}/admin/reviews/5/status`);
      expect(hide.request.body).toEqual({ status: 'HIDDEN' });
      flush(hide, review(5, { status: 'HIDDEN' }));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('son auteur a été notifié');
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([review(5, { status: 'HIDDEN' })], 0, 1, 10));
      await stable();

      button('Supprimer').click();
      await stable();
      dialogButton('Supprimer').click();
      await stable();
      flush(http.expectOne({ method: 'DELETE', url: `${API}/admin/reviews/5` }), null);
      await stable();
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([], 0, 0, 10));
      await stable();
      expect(text()).toContain('Aucun avis');
    });

    it('filters by sentiment and shows the AI badge', async () => {
      await harness.navigateByUrl('/admin/reviews?sentiment=NEGATIVE');
      const list = http.expectOne((r) => r.url === `${API}/admin/reviews`);
      expect(list.request.params.get('sentiment')).toBe('NEGATIVE');
      flush(list, page([review(5, { sentiment: 'NEGATIVE', comment: 'Bruyant' }), review(6, { sentiment: null })], 0, 2, 10));
      await stable();
      const pressed = [...el().querySelectorAll('[aria-label="Filtrer par sentiment"] button[aria-pressed="true"]')];
      expect(pressed.map((b) => b.textContent?.trim())).toEqual(['Négatif']);
      expect(text()).toContain('Sentiment estimé par l’IA : Négatif');
      expect(text()).toContain('Sentiment non analysé');

      button('Tous les sentiments').click();
      await stable();
      expect(http.expectOne((r) => r.url === `${API}/admin/reviews`).request.params.has('sentiment')).toBe(false);
    });

    it('runs a sentiment backfill and reloads the list', async () => {
      await harness.navigateByUrl('/admin/reviews');
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([review(5)], 0, 1, 10));
      await stable();

      button('Analyser les avis non classés').click();
      await stable();
      expect(button('Analyse en cours…').disabled).toBe(true);
      const backfill = http.expectOne((r) => r.url === `${API}/admin/reviews/sentiment/backfill`);
      expect(backfill.request.params.get('limit')).toBe('20');
      flush(backfill, { processed: 1, analyzed: 1, remaining: 0, model: 'gemini', message: '1 avis analysé, 0 restant à analyser.' });
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('1 avis analysé');
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([review(5, { sentiment: 'POSITIVE' })], 0, 1, 10));
      await stable();
      expect(text()).toContain('Positif');
    });

    it('shows the server message when the AI is not configured', async () => {
      await harness.navigateByUrl('/admin/reviews');
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([], 0, 0, 10));
      await stable();

      button('Analyser les avis non classés').click();
      await stable();
      flush(
        http.expectOne((r) => r.url === `${API}/admin/reviews/sentiment/backfill`),
        apiError(503, 'L’analyse de sentiment n’est pas configurée sur le serveur.'),
        { status: 503, statusText: 'Service Unavailable' },
      );
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('pas configurée');
    });

    it('shows the error state with a retry', async () => {
      await harness.navigateByUrl('/admin/reviews');
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), null, { status: 503, statusText: 'Unavailable' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger les avis');
      button('Réessayer').click();
      await stable();
      flush(http.expectOne((r) => r.url === `${API}/admin/reviews`), page([], 0, 0, 10));
    });
  });

  describe('reservations', () => {
    it('lists the pending requests', async () => {
      await harness.navigateByUrl('/admin/reservations?status=PENDING');
      const list = http.expectOne((r) => r.url === `${API}/admin/reservations`);
      expect(list.request.params.toString()).toBe('status=PENDING&page=0&size=20&sort=createdAt,desc');
      flush(list, page([reservation(31)], 0, 1, 20));
      await stable();
      expect(text()).toContain('Riad Yasmine');
      expect(text()).toContain('du 12 mars au 14 mars 2027');
      expect(el().querySelector('a[href="/admin/reservations/31"]')?.textContent).toContain('Traiter');
    });

    it('confirms a pending request with a note', async () => {
      await harness.navigateByUrl('/admin/reservations/31');
      flush(http.expectOne(`${API}/admin/reservations/31`), reservation(31));
      await stable();
      expect(text()).toContain('Arrivée tardive');
      type('#reservation-note', '  Bienvenue !  ');
      button('Confirmer la demande').click();
      await stable();
      const confirm = http.expectOne(`${API}/admin/reservations/31/confirm`);
      expect(confirm.request.body).toEqual({ adminNote: 'Bienvenue !' });
      expect(button('Confirmation…').disabled).toBe(true);
      flush(confirm, reservation(31, { status: 'CONFIRMED', adminNote: 'Bienvenue !', decidedAt: '2026-12-02T10:00:00Z' }));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('confirmée');
      expect(text()).not.toContain('Refuser la demande');
    });

    it('rejects after confirmation and shows the refusal of a request no longer pending', async () => {
      await harness.navigateByUrl('/admin/reservations/31');
      flush(http.expectOne(`${API}/admin/reservations/31`), reservation(31));
      await stable();
      button('Refuser la demande').click();
      await stable();
      http.expectNone(`${API}/admin/reservations/31/reject`);
      dialogButton('Refuser').click();
      await stable();
      const reject = http.expectOne(`${API}/admin/reservations/31/reject`);
      expect(reject.request.body).toEqual({ adminNote: null });
      flush(reject, apiError(422, 'Seule une demande en attente peut être confirmée ou refusée (statut actuel : CANCELLED)'), {
        status: 422,
        statusText: 'Unprocessable',
      });
      await stable();
      expect(el().querySelector('[role="alertdialog"] [role="alert"]')?.textContent).toContain('statut actuel : CANCELLED');
    });
  });
});
