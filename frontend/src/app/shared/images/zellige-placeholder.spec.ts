import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZelligePlaceholder } from './zellige-placeholder';

@Component({
  imports: [ZelligePlaceholder],
  template: `
    <mt-zellige-placeholder id="plain" class="block size-full" />
    <mt-zellige-placeholder id="ornament" ornament class="size-full" />
  `,
})
class Host {}

describe('ZelligePlaceholder', () => {
  it('draws the decorative zellige pattern, hidden from assistive technologies, with an optional ornament', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const plain = root.querySelector('#plain')!;
    const ornament = root.querySelector('#ornament')!;

    for (const el of [plain, ornament]) {
      expect(el.getAttribute('aria-hidden')).toBe('true');
      expect(el.classList).toContain('bg-zellige');
      expect(el.classList).toContain('image-fallback');
      expect(el.classList).toContain('size-full');
    }
    expect(plain.querySelector('svg')).toBeNull();
    expect(ornament.querySelector('svg')).not.toBeNull();
    expect(ornament.classList).toContain('flex');
  });
});
