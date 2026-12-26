import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { LandmarkService } from './landmark.service';

describe('LandmarkService', () => {
  let service: LandmarkService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(LandmarkService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the photo as multipart form data, in the "image" field', () => {
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'koutoubia.jpg', { type: 'image/jpeg' });
    let status = '';
    service.recognize(photo).subscribe((r) => (status = r.status));

    const req = http.expectOne(`${environment.apiBaseUrl}/vision/landmarks`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeInstanceOf(FormData);
    const sent = (req.request.body as FormData).get('image') as File;
    expect(sent.name).toBe('koutoubia.jpg');
    expect(sent.type).toBe('image/jpeg');
    // No JSON content type: the browser sets multipart/form-data with its boundary.
    expect(req.request.headers.has('Content-Type')).toBe(false);
    req.flush({ status: 'UNKNOWN', name: null, city: null, confidence: 0.2, description: null, catalogMatch: null, provider: 'Google Gemini', model: 'm' });
    expect(status).toBe('UNKNOWN');
  });
});
