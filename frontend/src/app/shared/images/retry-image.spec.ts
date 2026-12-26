import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IMAGE_RETRY_DELAYS_MS, RetryImage } from './retry-image';

@Component({
  imports: [RetryImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shown()) {
      <img [mtRetryImage]="url()" [mtRetryImageFallback]="fallback()" alt="" (imageLoaded)="loaded = loaded + 1" (imageFailed)="failed = failed + 1" />
    }
  `,
})
class Host {
  readonly url = signal('https://example.org/a.jpg');
  readonly shown = signal(true);
  readonly fallback = signal<string | null>(null);
  loaded = 0;
  failed = 0;
}

describe('RetryImage', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  /** Every `src` set on the image, in order: one per attempt. */
  let requests: string[];

  const img = () => fixture.nativeElement.querySelector('img') as HTMLImageElement | null;
  const state = () => img()?.getAttribute('data-image-state');
  const fire = (type: 'load' | 'error') => img()!.dispatchEvent(new Event(type));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    requests = [];
    const setAttribute = HTMLImageElement.prototype.setAttribute;
    vi.spyOn(HTMLImageElement.prototype, 'setAttribute').mockImplementation(function (this: HTMLImageElement, name, value) {
      if (name === 'src') {
        requests.push(value);
      }
      setAttribute.call(this, name, value);
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('waits 2 s then 8 s between attempts, three attempts in all', () => {
    expect(IMAGE_RETRY_DELAYS_MS).toEqual([2000, 8000]);
  });

  it('displays an image loaded at the first attempt', () => {
    expect(requests).toEqual(['https://example.org/a.jpg']);
    expect(img()!.getAttribute('src')).toBe('https://example.org/a.jpg');
    expect(state()).toBe('loading');

    fire('load');
    fixture.detectChanges();

    expect(state()).toBe('loaded');
    expect(host.loaded).toBe(1);
    expect(host.failed).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(requests).toHaveLength(1);
  });

  it('requests the same URL again 2 s after a failure, and displays it if that attempt succeeds', () => {
    fire('error');
    fixture.detectChanges();
    expect(state()).toBe('retrying');

    vi.advanceTimersByTime(1999);
    expect(requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(requests).toEqual(['https://example.org/a.jpg', 'https://example.org/a.jpg']);
    expect(state()).toBe('loading');

    fire('load');
    fixture.detectChanges();
    expect(state()).toBe('loaded');
    expect(host.loaded).toBe(1);
    expect(host.failed).toBe(0);
  });

  it('makes a last attempt 8 s after a second failure, and displays the image if it succeeds', () => {
    fire('error');
    vi.advanceTimersByTime(2000);
    fire('error');
    fixture.detectChanges();
    expect(state()).toBe('retrying');

    vi.advanceTimersByTime(7999);
    expect(requests).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(requests).toHaveLength(3);

    fire('load');
    fixture.detectChanges();
    expect(state()).toBe('loaded');
    expect(host.loaded).toBe(1);
    expect(host.failed).toBe(0);
  });

  it('gives up after three failures, without any further attempt', () => {
    fire('error');
    vi.advanceTimersByTime(2000);
    fire('error');
    vi.advanceTimersByTime(8000);
    expect(host.failed).toBe(0);
    fire('error');
    fixture.detectChanges();

    expect(state()).toBe('failed');
    expect(host.failed).toBe(1);
    expect(host.loaded).toBe(0);
    vi.advanceTimersByTime(600_000);
    expect(requests).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);

    // Late events are ignored: no second notification, no new attempt.
    fire('error');
    fire('load');
    expect(host.failed).toBe(1);
    expect(host.loaded).toBe(0);
    expect(requests).toHaveLength(3);
  });

  describe('with the original URL as fallback', () => {
    const SMALL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/F.jpg/500px-F.jpg';
    const ORIGINAL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/F.jpg/1280px-F.jpg';

    beforeEach(() => {
      host.url.set(SMALL);
      host.fallback.set(ORIGINAL);
      fixture.detectChanges();
      requests.length = 0;
    });

    /** The three attempts on the 500 px variant fail. */
    const failSmall = () => {
      fire('error');
      vi.advanceTimersByTime(2000);
      fire('error');
      vi.advanceTimersByTime(8000);
      fire('error');
      fixture.detectChanges();
    };

    it('keeps the 500 px variant when it loads, without requesting the original', () => {
      fire('load');
      fixture.detectChanges();
      expect(state()).toBe('loaded');
      vi.advanceTimersByTime(60_000);
      expect(requests).toEqual([]);
      expect(img()!.getAttribute('src')).toBe(SMALL);
    });

    it('keeps the 500 px variant when a new attempt on it succeeds', () => {
      fire('error');
      vi.advanceTimersByTime(2000);
      fire('load');
      fixture.detectChanges();
      expect(requests).toEqual([SMALL]);
      expect(state()).toBe('loaded');
    });

    it('requests the original once, right after the third failure of the 500 px variant, and displays it', () => {
      failSmall();
      expect(requests).toEqual([SMALL, SMALL, ORIGINAL]); // + the first request: 4 in all
      expect(img()!.getAttribute('src')).toBe(ORIGINAL);
      expect(state()).toBe('loading');
      expect(host.failed).toBe(0);

      fire('load');
      fixture.detectChanges();
      expect(state()).toBe('loaded');
      expect(host.loaded).toBe(1);
      expect(host.failed).toBe(0);
    });

    it('gives up when the original fails too, without any new attempt: four requests at most', () => {
      failSmall();
      fire('error');
      fixture.detectChanges();

      expect(state()).toBe('failed');
      expect(host.failed).toBe(1);
      vi.advanceTimersByTime(600_000);
      fire('error');
      expect(requests).toEqual([SMALL, SMALL, ORIGINAL]);
      expect(host.failed).toBe(1);
      expect(host.loaded).toBe(0);
    });

    it('makes no extra attempt when the fallback is the displayed URL itself', () => {
      host.url.set(ORIGINAL);
      fixture.detectChanges();
      requests.length = 0;
      failSmall();
      expect(state()).toBe('failed');
      expect(host.failed).toBe(1);
      expect(requests).toEqual([ORIGINAL, ORIGINAL]);
    });

    it('starts over on the 500 px variant for a new URL, even after falling back', () => {
      failSmall();
      host.url.set(SMALL.replace('F.jpg', 'G.jpg').replace('F.jpg', 'G.jpg'));
      fixture.detectChanges();
      expect(img()!.getAttribute('src')).toContain('500px-G.jpg');
      expect(state()).toBe('loading');
    });
  });

  it('ignores events received while waiting for a new attempt', () => {
    fire('error');
    fire('error');
    fire('load');
    expect(host.loaded).toBe(0);
    vi.advanceTimersByTime(2000);
    expect(requests).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the pending new attempt when the image is destroyed during the wait', () => {
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    fire('error');
    expect(host.failed).toBe(0);

    host.shown.set(false);
    fixture.detectChanges();

    expect(img()).toBeNull();
    expect(clear).toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(requests).toHaveLength(1);
    expect(host.failed).toBe(0);
  });

  it('clears the pending new attempt when the whole host is destroyed', () => {
    fire('error');
    fixture.destroy();
    vi.advanceTimersByTime(10_000);
    expect(requests).toHaveLength(1);
  });

  it('starts over with three attempts for a new URL', () => {
    fire('error');
    host.url.set('https://example.org/b.jpg');
    fixture.detectChanges();
    vi.advanceTimersByTime(2000); // the wait of the previous URL was cleared: no attempt for a.jpg

    expect(requests).toEqual(['https://example.org/a.jpg', 'https://example.org/b.jpg']);
    expect(requests.at(-1)).toBe('https://example.org/b.jpg');
    expect(state()).toBe('loading');

    fire('error');
    vi.advanceTimersByTime(2000);
    fire('error');
    vi.advanceTimersByTime(8000);
    expect(requests.slice(1)).toEqual(Array(3).fill('https://example.org/b.jpg'));
    fire('load');
    fixture.detectChanges();
    expect(state()).toBe('loaded');
  });
});
