import { CARD_IMAGE_WIDTH, DETAIL_IMAGE_WIDTH, displayableImageUrl, resizedImageUrl } from './image-url';

const THUMB =
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Medersa_Bou_Inania.jpg/1280px-Medersa_Bou_Inania.jpg';

describe('resizedImageUrl', () => {
  it('uses 500 px for cards and keeps 1280 px for detail views', () => {
    expect(CARD_IMAGE_WIDTH).toBe(500);
    expect(DETAIL_IMAGE_WIDTH).toBe(1280);
  });

  it('asks a Wikimedia Commons thumbnail at the width of the view', () => {
    expect(resizedImageUrl(THUMB, 500)).toBe(
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Medersa_Bou_Inania.jpg/500px-Medersa_Bou_Inania.jpg',
    );
    expect(resizedImageUrl(THUMB, 1280)).toBe(THUMB);
  });

  it('handles thumbnails served by upload.wikimedia.org and encoded file names', () => {
    const url =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Caf%C3%A9_Clock.jpg/1280px-Caf%C3%A9_Clock.jpg';
    expect(resizedImageUrl(url, 500)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Caf%C3%A9_Clock.jpg/500px-Caf%C3%A9_Clock.jpg',
    );
  });

  it('never asks a thumbnail wider than the stored one', () => {
    const small = THUMB.replace('/1280px-', '/330px-');
    expect(resizedImageUrl(small, 500)).toBe(small);
  });

  it('leaves Commons originals and any other URL unchanged', () => {
    const original = 'https://upload.wikimedia.org/wikipedia/commons/9/98/Jewish_Museum_of_Casablanca_Morocco.jpg';
    expect(resizedImageUrl(original, 500)).toBe(original);
    expect(resizedImageUrl('https://example.org/photos/1280px-x.jpg', 500)).toBe('https://example.org/photos/1280px-x.jpg');
    expect(resizedImageUrl(`${THUMB}?x=1`, 500)).toBe(`${THUMB}?x=1`);
  });
});

describe('displayableImageUrl', () => {
  it('keeps absolute http(s) URLs only', () => {
    expect(displayableImageUrl(` ${THUMB} `)).toBe(THUMB);
    expect(displayableImageUrl('javascript:alert(1)')).toBeNull();
    expect(displayableImageUrl('photo.jpg')).toBeNull();
    expect(displayableImageUrl('  ')).toBeNull();
    expect(displayableImageUrl(null)).toBeNull();
  });
});
