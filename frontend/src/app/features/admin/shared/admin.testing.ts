/** Test helpers of the admin specs (not used by the application). */
import { TestRequest } from '@angular/common/http/testing';
import { RouterTestingHarness } from '@angular/router/testing';

import { AdminReservation, ListingSummary } from '../../../core/api/admin';
import { Destination } from '../../../core/api/destination';

export const destination = (id: number, overrides: Partial<Destination> = {}): Destination => ({
  id,
  name: `Destination ${id}`,
  description: 'Description',
  city: 'Marrakech',
  region: 'Marrakech-Safi',
  category: 'CITY',
  imageUrl: null,
  latitude: null,
  longitude: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

export const listingSummary = (id: number, overrides: Partial<ListingSummary> = {}): ListingSummary => ({
  id,
  type: 'RESTAURANT',
  name: `Service ${id}`,
  destination: { id: 1, name: 'Marrakech', city: 'Marrakech', region: 'Marrakech-Safi' },
  imageUrl: null,
  status: 'ACTIVE',
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

export const reservation = (id: number, overrides: Partial<AdminReservation> = {}): AdminReservation => ({
  id,
  status: 'PENDING',
  listing: {
    type: 'ACCOMMODATION',
    id: 9,
    name: 'Riad Yasmine',
    city: 'Marrakech',
    region: 'Marrakech-Safi',
    imageUrl: null,
    destinationId: 1,
    latitude: null,
    longitude: null,
    price: null,
    priceUnit: null,
  },
  requester: { id: 2, email: 'amal@example.ma', firstName: 'Amal', lastName: 'Bennani' },
  startDate: '2027-03-12',
  endDate: '2027-03-14',
  guests: 2,
  message: 'Arrivée tardive',
  adminNote: null,
  decidedAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

/** A Spring validation error (400) with field messages. */
export const validationError = (fieldErrors: Record<string, string>) => ({
  timestamp: '',
  status: 400,
  error: 'Bad Request',
  message: 'Les données envoyées sont invalides',
  path: '',
  fieldErrors,
});

/** A business error (`ApiError`) with its message. */
export const apiError = (status: number, message: string) => ({ timestamp: '', status, error: '', message, path: '' });

export const flush = (req: TestRequest, body: unknown, init?: { status: number; statusText: string }) =>
  req.flush(body as Parameters<TestRequest['flush']>[0], init);

/** DOM helpers bound to a harness. */
export function dom(harness: () => RouterTestingHarness) {
  const el = () => harness().routeNativeElement!;
  return {
    el,
    text: () => el().textContent!.replace(/\s+/g, ' '),
    stable: () => harness().fixture.whenStable(),
    button: (label: string) =>
      [...el().ownerDocument.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label),
      )!,
    type: (selector: string, value: string) => {
      const input = el().querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    },
    select: (selector: string, value: string) => {
      const select = el().querySelector<HTMLSelectElement>(selector)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    },
  };
}
