import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Pagination, paginationItems } from './pagination';

@Component({
  imports: [Pagination],
  template: `<mt-pagination [page]="page()" [totalPages]="total()" label="Pages des résultats" />`,
})
class Host {
  readonly page = signal(1);
  readonly total = signal(1);
}

describe('paginationItems', () => {
  it.each([
    [1, 1, [1]],
    [1, 3, [1, 2, 3]],
    [1, 12, [1, 2, 'gap', 12]],
    [5, 12, [1, 'gap', 4, 5, 6, 'gap', 12]],
    [3, 12, [1, 2, 3, 4, 'gap', 12]],
    [12, 12, [1, 'gap', 11, 12]],
    [4, 7, [1, 2, 3, 4, 5, 6, 7]],
  ])('page %i of %i → %j', (current, total, expected) => {
    expect(paginationItems(current, total)).toEqual(expected);
  });
});

describe('Pagination', () => {
  let harness: RouterTestingHarness;
  let host: Host;
  let element: HTMLElement;

  const render = async (page: number, total: number) => {
    host.page.set(page);
    host.total.set(total);
    await harness.fixture.whenStable();
  };
  const links = () => [...element.querySelectorAll<HTMLAnchorElement>('a')];

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'destinations', component: Host }])] });
    harness = await RouterTestingHarness.create();
    host = await harness.navigateByUrl('/destinations?category=DESERT&page=5', Host);
    element = harness.routeNativeElement!;
  });

  it('labels the navigation landmark', async () => {
    await render(5, 12);

    expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe('Pages des résultats');
  });

  it('marks the current page and links the others, keeping the other query params', async () => {
    await render(5, 12);

    const current = element.querySelector('[aria-current="page"]')!;
    expect(current.tagName).toBe('SPAN');
    expect(current.textContent?.replace(/\s+/g, ' ').trim()).toBe('Page 5');
    expect(links().map((a) => a.getAttribute('href'))).toEqual([
      '/destinations?category=DESERT&page=4',
      '/destinations?category=DESERT',
      '/destinations?category=DESERT&page=4',
      '/destinations?category=DESERT&page=6',
      '/destinations?category=DESERT&page=12',
      '/destinations?category=DESERT&page=6',
    ]);
    expect(element.querySelectorAll('li [aria-hidden="true"]')).toHaveLength(2);
  });

  it('disables "Précédent" on the first page and "Suivant" on the last one', async () => {
    await render(1, 3);
    expect(element.querySelector('[aria-disabled="true"]')?.textContent).toContain('Précédent');
    expect(links().find((a) => a.rel === 'next')?.getAttribute('href')).toBe('/destinations?category=DESERT&page=2');

    await render(3, 3);
    expect(element.querySelector('[aria-disabled="true"]')?.textContent).toContain('Suivant');
    expect(links().find((a) => a.rel === 'prev')?.getAttribute('href')).toBe('/destinations?category=DESERT&page=2');
  });

  it('shows a compact indicator for small screens', async () => {
    await render(2, 9);

    expect(element.textContent).toContain('Page 2 sur 9');
  });
});
