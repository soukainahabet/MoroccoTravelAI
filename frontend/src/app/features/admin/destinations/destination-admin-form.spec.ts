import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { apiError, destination, dom, flush, validationError } from '../shared/admin.testing';
import DestinationAdminForm from './destination-admin-form';
import DestinationAdminList from './destination-admin-list';

const API = `${environment.apiBaseUrl}/destinations`;

describe('Destinations administration', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const { el, text, stable, button, type, select } = dom(() => harness);
  const errorOf = (id: string) => el().querySelector(`#${id}-error`)?.textContent?.trim();

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'admin/destinations', component: DestinationAdminList },
            { path: 'admin/destinations/new', component: DestinationAdminForm },
            { path: 'admin/destinations/:id/edit', component: DestinationAdminForm },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('form', () => {
    it('checks the fields like the backend before sending anything', async () => {
      await harness.navigateByUrl('/admin/destinations/new');
      type('#destination-name', '   ');
      type('#destination-image', 'ftp://files.example/a.jpg');
      type('#destination-latitude', '91');
      button('Créer la destination').click();
      await stable();

      expect(errorOf('destination-name')).toBe('Le nom est obligatoire.');
      expect(errorOf('destination-description')).toBe('La description est obligatoire.');
      expect(errorOf('destination-category')).toBe('La catégorie est obligatoire.');
      expect(errorOf('destination-image')).toContain('http:// ou https://');
      expect(errorOf('destination-latitude')).toBe('La valeur maximale est 90.');
      expect(el().querySelector('#destination-name')?.getAttribute('aria-invalid')).toBe('true');
      expect(el().querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
      http.expectNone(API);
    });

    it('creates a destination, then opens its edit page with its media', async () => {
      await harness.navigateByUrl('/admin/destinations/new');
      type('#destination-name', ' Chefchaouen ');
      type('#destination-description', 'La perle bleue du Rif');
      type('#destination-city', 'Chefchaouen');
      type('#destination-region', 'Tanger-Tétouan-Al Hoceïma');
      select('#destination-category', 'MEDINA');
      type('#destination-latitude', '35.1688');
      type('#destination-longitude', '-5.2636');
      button('Créer la destination').click();
      await stable();

      const req = http.expectOne(API);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        name: 'Chefchaouen',
        description: 'La perle bleue du Rif',
        city: 'Chefchaouen',
        region: 'Tanger-Tétouan-Al Hoceïma',
        category: 'MEDINA',
        imageUrl: null,
        latitude: 35.1688,
        longitude: -5.2636,
      });
      expect(button('Enregistrement…').disabled).toBe(true);
      flush(req, destination(12, { name: 'Chefchaouen' }));
      await stable();

      expect(TestBed.inject(Router).url).toBe('/admin/destinations/12/edit');
      flush(http.expectOne(`${API}/12`), destination(12, { name: 'Chefchaouen' }));
      await stable();
      flush(http.expectOne(`${API}/12/media`), []);
      await stable();
      expect(text()).toContain('La destination a été créée');
      expect(text()).toContain('Aucun média pour le moment');
    });

    it('puts the server field errors on the fields and shows conflicts above the form', async () => {
      await harness.navigateByUrl('/admin/destinations/4/edit');
      flush(http.expectOne(`${API}/4`), destination(4, { name: 'Fès', imageUrl: 'https://img.example/fes.jpg', latitude: 34.03 }));
      await stable();
      flush(http.expectOne(`${API}/4/media`), []);
      await stable();
      expect(el().querySelector<HTMLInputElement>('#destination-name')?.value).toBe('Fès');
      expect(el().querySelector<HTMLInputElement>('#destination-latitude')?.value).toBe('34.03');

      button('Enregistrer').click();
      await stable();
      const put = http.expectOne(`${API}/4`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toMatchObject({ name: 'Fès', imageUrl: 'https://img.example/fes.jpg', latitude: 34.03, longitude: null });
      flush(put, validationError({ city: 'La ville ne doit pas dépasser 100 caractères' }), { status: 400, statusText: 'Bad Request' });
      await stable();
      expect(errorOf('destination-city')).toBe('La ville ne doit pas dépasser 100 caractères');

      type('#destination-city', 'Fès');
      button('Enregistrer').click();
      await stable();
      flush(http.expectOne(`${API}/4`), apiError(409, 'Une destination nommée « Fès » existe déjà'), { status: 409, statusText: 'Conflict' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('existe déjà');

      button('Enregistrer').click();
      await stable();
      flush(http.expectOne(`${API}/4`), destination(4, { name: 'Fès' }));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('Les modifications ont été enregistrées');
    });

    it('reports an unknown destination', async () => {
      await harness.navigateByUrl('/admin/destinations/99/edit');
      flush(http.expectOne(`${API}/99`), apiError(404, 'Destination introuvable'), { status: 404, statusText: 'Not Found' });
      await stable();
      expect(text()).toContain('Destination introuvable');
    });
  });

  describe('list', () => {
    it('searches, and shows the server refusal of a deletion in the confirmation dialog', async () => {
      await harness.navigateByUrl('/admin/destinations?name=fes');
      const search = http.expectOne((r) => r.url === `${API}/search`);
      expect(search.request.params.toString()).toBe('name=fes&page=0&size=20&sort=name,asc');
      flush(search, page([destination(4, { name: 'Fès' })], 0, 1, 20));
      await stable();
      expect(text()).toContain('1 destination');

      button('Supprimer').click();
      await stable();
      const dialog = () => el().querySelector('[role="alertdialog"]');
      expect(dialog()?.textContent).toContain('Supprimer cette destination ?');
      const confirm = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Supprimer')!;
      confirm.click();
      await stable();
      const del = http.expectOne(`${API}/4`);
      expect(del.request.method).toBe('DELETE');
      expect(confirm.disabled).toBe(true);
      flush(del, apiError(409, 'Opération refusée : contrainte d’intégrité des données violée'), { status: 409, statusText: 'Conflict' });
      await stable();
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain('contrainte d’intégrité');

      confirm.click();
      await stable();
      flush(http.expectOne(`${API}/4`), null);
      await stable();
      expect(dialog()).toBeNull();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('a été supprimée');
      flush(http.expectOne((r) => r.url === `${API}/search`), page([], 0, 0, 20));
      await stable();
      expect(text()).toContain('Aucune destination ne correspond');
    });
  });
});
