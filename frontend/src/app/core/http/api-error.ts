import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../api/api-error';

/** True when a response body has the backend's `ApiError` shape. */
export function isApiError(body: unknown): body is ApiError {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as ApiError).status === 'number' &&
    typeof (body as ApiError).message === 'string'
  );
}

/** User-facing French message for a failed HTTP call. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.';
    }
    if (isApiError(error.error) && error.error.message.trim()) {
      return error.error.message;
    }
    if (error.status >= 500) {
      return 'Le serveur a rencontré un problème. Réessayez dans quelques instants.';
    }
  }
  return 'Une erreur inattendue est survenue. Réessayez.';
}
