import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError, toArray } from 'rxjs';

import { toLoadState } from './load-state';

describe('toLoadState', () => {
  it('emits loading then success', async () => {
    const states = await firstValueFrom(toLoadState(of(42)).pipe(toArray()));

    expect(states).toEqual([{ status: 'loading' }, { status: 'success', value: 42 }]);
  });

  it('turns an HTTP error into an error state with its status and the API message', async () => {
    const error = new HttpErrorResponse({
      status: 404,
      error: { status: 404, message: 'Destination introuvable : 9', timestamp: '', error: 'Not Found', path: '' },
    });
    const states = await firstValueFrom(toLoadState(throwError(() => error)).pipe(toArray()));

    expect(states[1]).toEqual({ status: 'error', message: 'Destination introuvable : 9', httpStatus: 404 });
  });

  it('reports a non-HTTP failure without status', async () => {
    const states = await firstValueFrom(toLoadState(throwError(() => new Error('boom'))).pipe(toArray()));

    expect(states[1]).toMatchObject({ status: 'error', httpStatus: null });
  });
});
