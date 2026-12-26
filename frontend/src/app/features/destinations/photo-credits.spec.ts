import { PHOTO_CREDITS, photoCreditFor } from './photo-credits';

describe('PHOTO_CREDITS', () => {
  it('credits one photo for each of the 15 destinations, without duplicate URL', () => {
    expect(PHOTO_CREDITS).toHaveLength(15);
    expect(new Set(PHOTO_CREDITS.map((c) => c.imageUrl)).size).toBe(15);
  });

  it.each(PHOTO_CREDITS.map((c) => [c.author, c]))(
    'gives author, licence, licence link and Commons source page (%s)',
    (_author, credit) => {
      expect(credit.author.trim()).not.toBe('');
      expect(credit.author).not.toMatch(/[<>[\]]/);
      expect(credit.description.trim()).not.toBe('');
      expect(credit.license).toMatch(/^CC BY(-SA)? \d\.\d$/);
      expect(credit.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/\d\.\d\/?$/);
      // Licence name and link describe the same licence
      const [, kind, version] = credit.license.match(/^CC (BY(?:-SA)?) (\d\.\d)$/)!;
      expect(credit.licenseUrl).toContain(`/${kind.toLowerCase()}/${version}`);
      expect(credit.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(credit.imageUrl).toMatch(/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//);
      expect(credit.imageUrl).not.toContain('utm_');
      expect(credit.imageUrl.length).toBeLessThanOrEqual(500);
    },
  );
});

describe('photoCreditFor', () => {
  const [first] = PHOTO_CREDITS;

  it('finds the credit of a known photo, also with surrounding spaces', () => {
    expect(photoCreditFor(first.imageUrl)).toBe(first);
    expect(photoCreditFor(`  ${first.imageUrl} `)).toBe(first);
  });

  it.each([[null], [undefined], [''], ['   '], ['pas-une-url'], ['https://example.org/photo.jpg']])(
    'returns null for %j',
    (url) => {
      expect(photoCreditFor(url)).toBeNull();
    },
  );
});
