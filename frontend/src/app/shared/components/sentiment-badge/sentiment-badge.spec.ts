import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ReviewSentiment } from '../../../core/api/review';
import { SentimentBadge } from './sentiment-badge';

@Component({
  imports: [SentimentBadge],
  template: `<mt-sentiment-badge [sentiment]="sentiment()" />`,
})
class Host {
  readonly sentiment = signal<ReviewSentiment | null | undefined>(null);
}

describe('SentimentBadge', () => {
  const render = async (sentiment: ReviewSentiment | null | undefined) => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.sentiment.set(sentiment);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('writes the French label of each sentiment, with an accessible prefix', async () => {
    expect((await render('POSITIVE')).textContent).toContain('Positif');
    expect((await render('NEUTRAL')).textContent).toContain('Neutre');
    const negative = await render('NEGATIVE');
    expect(negative.textContent?.replace(/\s+/g, ' ')).toContain('Sentiment estimé par l’IA : Négatif');
    expect(negative.querySelector('span')?.getAttribute('title')).toContain('Négatif');
  });

  it('uses a distinct tone per sentiment', async () => {
    expect((await render('POSITIVE')).querySelector('span')?.className).toContain('bg-cedar-100');
    expect((await render('NEGATIVE')).querySelector('span')?.className).toContain('bg-terracotta-100');
  });

  it('renders nothing while the review is not analysed', async () => {
    expect((await render(null)).querySelector('span')).toBeNull();
    expect((await render(undefined)).textContent?.trim()).toBe('');
  });
});
