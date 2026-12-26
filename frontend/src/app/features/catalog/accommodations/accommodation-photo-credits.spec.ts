import { PHOTO_CREDITS, photoCreditFor } from '../../destinations/photo-credits';
import { LISTING_PHOTO_CREDITS } from '../shared/listing-photo-credits';
import { ACCOMMODATION_PHOTO_CREDITS } from './accommodation-photo-credits';

const LICENSES: Record<string, RegExp> = {
  CC0: /^https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/$/,
  'CC BY': /^https:\/\/creativecommons\.org\/licenses\/by\/(\d\.\d)\/$/,
  'CC BY-SA': /^https:\/\/creativecommons\.org\/licenses\/by-sa\/(\d\.\d)\/$/,
};

describe('ACCOMMODATION_PHOTO_CREDITS', () => {
  it('credits the 20 accommodation photos, each URL once, none shared with a destination or another listing', () => {
    expect(ACCOMMODATION_PHOTO_CREDITS).toHaveLength(20);
    const urls = ACCOMMODATION_PHOTO_CREDITS.map((c) => c.imageUrl);
    expect(new Set(urls).size).toBe(20);
    const others = new Set([...PHOTO_CREDITS, ...LISTING_PHOTO_CREDITS].map((c) => c.imageUrl));
    expect(urls.filter((url) => others.has(url))).toEqual([]);
  });

  it.each(ACCOMMODATION_PHOTO_CREDITS.map((c) => [c.sourceUrl.slice(c.sourceUrl.indexOf('File:') + 5, 70), c]))(
    'gives author, a free licence with its own link and the Commons page of the same photo (%s)',
    (_file, credit) => {
      expect(credit.author.trim()).not.toBe('');
      expect(credit.author.length).toBeLessThanOrEqual(60);
      expect(credit.author).not.toMatch(/[<>[\]]|https?:/);
      expect(credit.description.trim()).not.toBe('');

      // Free licences only (no NC, no ND); the link names the same licence and version
      const [, kind, version] = credit.license.match(/^(CC0|CC BY(?:-SA)?)(?: (\d\.\d))?$/)!;
      const link = credit.licenseUrl.match(LICENSES[kind]);
      expect(link).not.toBeNull();
      expect(link![1]).toBe(version); // both undefined for CC0, which has no version

      // Wikimedia Commons only, the image and its description page being the same file
      expect(credit.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(credit.imageUrl).toMatch(/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//);
      expect(credit.imageUrl).not.toContain('utm_');
      expect(credit.imageUrl.length).toBeLessThanOrEqual(500);
    },
  );

  it('marks the 12 photos that do not show the establishment itself, and announces each one in its description', () => {
    const representative = ACCOMMODATION_PHOTO_CREDITS.filter((c) => c.representative);
    expect(representative).toHaveLength(12);
    for (const credit of representative) expect(credit.description).toMatch(/^Photo d'illustration : /);
    for (const credit of ACCOMMODATION_PHOTO_CREDITS.filter((c) => !c.representative)) {
      expect(credit.description).not.toContain('illustration');
    }
  });

  it('leaves the activity and restaurant credits as they were (71 photos)', () => {
    expect(LISTING_PHOTO_CREDITS).toHaveLength(71);
  });
});

describe('photoCreditFor with accommodation photos', () => {
  it('finds the credit of every accommodation photo', () => {
    for (const credit of ACCOMMODATION_PHOTO_CREDITS) {
      expect(photoCreditFor(credit.imageUrl)).toBe(credit);
    }
  });

  it('still finds the destination and listing photos', () => {
    expect(photoCreditFor(PHOTO_CREDITS[0].imageUrl)).toBe(PHOTO_CREDITS[0]);
    expect(photoCreditFor(LISTING_PHOTO_CREDITS[0].imageUrl)).toBe(LISTING_PHOTO_CREDITS[0]);
  });

  it('credits nothing for the stored LallaBaya image, a Google search link that is not a reusable photo', () => {
    expect(photoCreditFor('https://www.google.com/imgres?q=riad%20marrakech%20images&imgurl=https%3A%2F%2Fcf.bstatic.com%2Fx.jpg')).toBeNull();
  });
});
