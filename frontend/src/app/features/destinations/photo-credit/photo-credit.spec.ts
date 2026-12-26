import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PhotoCredit } from '../photo-credits';
import { PhotoCreditLine } from './photo-credit';

const CREDIT: PhotoCredit = {
  imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg',
  description: 'Une photo',
  author: 'Jane Doe',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg',
};

@Component({
  imports: [PhotoCreditLine],
  template: `<mt-photo-credit [credit]="credit" />`,
})
class Host {
  credit: PhotoCredit = CREDIT;
}

async function render(credit: PhotoCredit): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.credit = credit;
  await fixture.whenStable();
  return fixture.nativeElement;
}

describe('PhotoCreditLine', () => {
  it('names Flickr as the source of a Flickr photo', async () => {
    const element = await render({ ...CREDIT, sourceUrl: 'https://www.flickr.com/photos/someone/123456789' });
    const author = element.querySelector('a')!;
    expect(author.textContent).toContain('source sur Flickr');
    expect(author.textContent).not.toContain('Wikimedia');
  });

  it('announces a representative photo as a "Photo d’illustration"', async () => {
    const element = await render({ ...CREDIT, representative: true });
    expect(element.textContent?.replace(/\s+/g, ' ')).toContain('Photo d’illustration : Jane Doe');
  });

  it('keeps "Photo :" for a photo of the place itself', async () => {
    const element = await render(CREDIT);
    expect(element.textContent).not.toContain('illustration');
  });

  it('links the author to the Commons page and the licence to its text, in a new tab', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.textContent?.replace(/\s+/g, ' ')).toContain('Photo : Jane Doe');
    const [author, licence] = [...element.querySelectorAll<HTMLAnchorElement>('a')];
    expect(author.getAttribute('href')).toBe(CREDIT.sourceUrl);
    expect(author.textContent).toContain('Jane Doe');
    expect(author.textContent).toContain('Wikimedia Commons');
    expect(licence.getAttribute('href')).toBe(CREDIT.licenseUrl);
    expect(licence.textContent).toContain('CC BY-SA 4.0');
    for (const link of [author, licence]) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });
});
