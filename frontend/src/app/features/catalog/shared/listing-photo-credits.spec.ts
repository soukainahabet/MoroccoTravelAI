import { resizedImageUrl } from '../../../shared/images/image-url';
import { PHOTO_CREDITS, photoCreditFor } from '../../destinations/photo-credits';
import { LISTING_PHOTO_CREDITS } from './listing-photo-credits';

const LICENSES: Record<string, RegExp> = {
  CC0: /^https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/$/,
  'CC BY': /^https:\/\/creativecommons\.org\/licenses\/by\/(\d\.\d)\/$/,
  'CC BY-SA': /^https:\/\/creativecommons\.org\/licenses\/by-sa\/(\d\.\d)\/$/,
  'CC BY-NC': /^https:\/\/creativecommons\.org\/licenses\/by-nc\/(\d\.\d)\/$/,
};
/** The only non-commercial photos (Bab Ssour, Sacré-Cœur), accepted because the project is academic and non-commercial. */
const NON_COMMERCIAL_SOURCE = 'https://www.flickr.com/photos/48570982@N08/32313945388';
const SACRE_COEUR_SOURCE = 'https://www.flickr.com/photos/anitagould/55029421976';
const NON_COMMERCIAL_SOURCES = [NON_COMMERCIAL_SOURCE, SACRE_COEUR_SOURCE];

describe('LISTING_PHOTO_CREDITS', () => {
  it('credits the 71 validated photos (66 Commons, 5 Flickr), each URL once, none shared with a destination', () => {
    expect(LISTING_PHOTO_CREDITS).toHaveLength(71);
    const urls = LISTING_PHOTO_CREDITS.map((c) => c.imageUrl);
    expect(new Set(urls).size).toBe(71);
    expect(urls.filter((url) => url.startsWith('https://live.staticflickr.com/'))).toHaveLength(5);
    const destinationUrls = new Set(PHOTO_CREDITS.map((c) => c.imageUrl));
    expect(urls.filter((url) => destinationUrls.has(url))).toEqual([]);
  });

  it('leaves out the two photos set aside (Parc national d’Ifrane, Grande mosquée d’Oujda)', () => {
    const sources = LISTING_PHOTO_CREDITS.map((c) => c.sourceUrl).join('\n');
    expect(sources).not.toContain('Ifrane2013');
    expect(sources).not.toContain('LA_GRANDE_MOSQUEE');
  });

  it.each(
    LISTING_PHOTO_CREDITS.map((c) => [
      c.sourceUrl.includes('File:') ? c.sourceUrl.slice(c.sourceUrl.indexOf('File:') + 5, 60) : c.sourceUrl,
      c,
    ]),
  )(
    'gives author, a free licence with its own link and the source page of the same photo (%s)',
    (_file, credit) => {
      expect(credit.author.trim()).not.toBe('');
      expect(credit.author.length).toBeLessThanOrEqual(60);
      expect(credit.author).not.toMatch(/[<>[\]]|https?:/);
      expect(credit.description.trim()).not.toBe('');

      // Only CC BY, CC BY-SA and CC0 (plus CC BY-NC for the single photo noted as non-commercial); the link names the
      // same licence and version
      const [, kind, version] = credit.license.match(/^(CC0|CC BY(?:-SA|-NC)?)(?: (\d\.\d))?$/)!;
      expect(kind === 'CC BY-NC').toBe(NON_COMMERCIAL_SOURCES.includes(credit.sourceUrl));
      expect(kind === 'CC0' ? version : version?.length).toBe(kind === 'CC0' ? undefined : 3);
      const link = credit.licenseUrl.match(LICENSES[kind]);
      expect(link).not.toBeNull();
      expect(link![1]).toBe(version);

      // Wikimedia Commons or Flickr only (no Google thumbnail nor image without a checkable licence), the image and
      // its source page being the same photo
      const flickr = credit.imageUrl.match(/^https:\/\/live\.staticflickr\.com\/\d+\/(\d+)_[0-9a-f]+_b\.jpg$/);
      if (flickr) {
        expect(credit.sourceUrl).toMatch(/^https:\/\/www\.flickr\.com\/photos\/[^/]+\/\d+$/);
        expect(credit.sourceUrl.endsWith(`/${flickr[1]}`)).toBe(true);
      } else {
        expect(credit.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
        expect(credit.imageUrl).toMatch(
          /^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//,
        );
      }
      expect(credit.imageUrl).not.toContain('utm_');
      expect(credit.imageUrl.length).toBeLessThanOrEqual(500);
    },
  );
});

describe('representative photos', () => {
  const representative = LISTING_PHOTO_CREDITS.filter((c) => c.representative);

  it('marks the 8 photos that do not show the place itself, and announces each one in its description', () => {
    expect(representative).toHaveLength(8);
    for (const credit of representative) expect(credit.description).toMatch(/^Photo d'illustration : /);
    for (const credit of LISTING_PHOTO_CREDITS.filter((c) => !c.representative)) {
      expect(credit.description).not.toContain('illustration');
    }
  });

  it('keeps the 59 photos integrated before as photos of the place itself, unchanged', () => {
    expect(LISTING_PHOTO_CREDITS.slice(0, 59).some((c) => c.representative)).toBe(false);
  });
});

describe('photoCreditFor with listing photos', () => {
  it('finds the credit of an activity or restaurant photo', () => {
    for (const credit of LISTING_PHOTO_CREDITS) {
      expect(photoCreditFor(credit.imageUrl)).toBe(credit);
    }
  });

  it('credits the five Flickr photos, displayed at their stored URL (never resized)', () => {
    const flickr = LISTING_PHOTO_CREDITS.filter((c) => c.sourceUrl.startsWith('https://www.flickr.com/'));
    expect(flickr.map((c) => [c.author, c.license, c.licenseUrl, c.sourceUrl])).toEqual([
      ['nathalie_r', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 'https://www.flickr.com/photos/35192798@N00/3636644750'],
      ['agharass', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 'https://www.flickr.com/photos/agharass/4321926631'],
      ['David Berkowitz', 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/', 'https://www.flickr.com/photos/25897810@N00/8138977063'],
      ['Leng Cheng', 'CC BY-NC 2.0', 'https://creativecommons.org/licenses/by-nc/2.0/', NON_COMMERCIAL_SOURCE],
      ['Anita363', 'CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/', SACRE_COEUR_SOURCE],
    ]);
    for (const credit of flickr) {
      expect(resizedImageUrl(credit.imageUrl, 500)).toBe(credit.imageUrl);
      expect(resizedImageUrl(credit.imageUrl, 1280)).toBe(credit.imageUrl);
      expect(photoCreditFor(credit.imageUrl)).toBe(credit);
    }
  });

  it('still finds the destination photos', () => {
    expect(photoCreditFor(PHOTO_CREDITS[0].imageUrl)).toBe(PHOTO_CREDITS[0]);
  });

  it.each([
    ['https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR'],
    ['https://www.google.com/imgres?imgurl=https://example.org/a.jpg'],
    ['https://images.pexels.com/photos/1/pexels-photo-1.jpeg'],
  ])('credits nothing for a photo outside the list (%s)', (url) => {
    expect(photoCreditFor(url)).toBeNull();
  });
});
