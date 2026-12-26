import { HttpErrorResponse } from '@angular/common/http';

import { errorMessage, isApiError } from './api-error';

describe('api-error', () => {
  const apiError = {
    timestamp: '2026-12-15T10:00:00Z',
    status: 400,
    error: 'Bad Request',
    message: "Valeur invalide 'FOO' pour le paramètre 'category'",
    path: '/api/destinations/search',
  };

  it('recognizes the backend ApiError body', () => {
    expect(isApiError(apiError)).toBe(true);
    expect(isApiError({ message: 'x' })).toBe(false);
    expect(isApiError(null)).toBe(false);
    expect(isApiError('Bad Request')).toBe(false);
  });

  it('uses the backend message when there is one', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 400, error: apiError }))).toBe(apiError.message);
  });

  it('explains network failures (status 0)', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }))).toContain(
      'Impossible de joindre le serveur',
    );
  });

  it('falls back to a generic message for server errors without body', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 502, error: '<html>Bad gateway</html>' }))).toContain(
      'Le serveur a rencontré un problème',
    );
  });

  it('falls back to a generic message for anything else', () => {
    expect(errorMessage(new Error('boom'))).toBe('Une erreur inattendue est survenue. Réessayez.');
  });
});
