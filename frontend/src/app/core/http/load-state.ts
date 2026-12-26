import { HttpErrorResponse } from '@angular/common/http';
import { catchError, map, Observable, of, startWith } from 'rxjs';

import { errorMessage } from './api-error';

/** State of an asynchronous load, for templates (`@switch (state.status)`). */
export type LoadState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string; readonly httpStatus: number | null }
  | { readonly status: 'success'; readonly value: T };

export const LOADING: LoadState<never> = { status: 'loading' };

/** Wraps a request: emits `loading`, then `success` or `error` (never errors itself). */
export function toLoadState<T>(source: Observable<T>): Observable<LoadState<T>> {
  return source.pipe(
    map((value): LoadState<T> => ({ status: 'success', value })),
    catchError((error: unknown) =>
      of<LoadState<T>>({
        status: 'error',
        message: errorMessage(error),
        httpStatus: error instanceof HttpErrorResponse ? error.status : null,
      }),
    ),
    startWith(LOADING),
  );
}
