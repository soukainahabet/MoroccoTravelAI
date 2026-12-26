import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { AssistantPlanRequest } from '../../../core/api/assistant';
import { AssistantService } from './assistant.service';

describe('AssistantService', () => {
  let service: AssistantService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/assistant`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AssistantService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the status', () => {
    service.status().subscribe();
    expect(http.expectOne(`${base}/status`).request.method).toBe('GET');
  });

  it('posts a plan request', () => {
    const request: AssistantPlanRequest = {
      destinationId: 1, startDate: '2027-01-10', days: 3, travelerProfile: 'COUPLE', travelerCount: 2,
      budget: 5000, preferences: ['NATURE'], message: null,
    };
    service.plan(request).subscribe();
    const req = http.expectOne(`${base}/plan`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
  });

  it('saves an itinerary with its items', () => {
    service.save({ itinerary: { title: 'T', description: null, startDate: null, endDate: null }, items: [] }).subscribe();
    const req = http.expectOne(`${base}/itineraries`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.items).toEqual([]);
  });
});
