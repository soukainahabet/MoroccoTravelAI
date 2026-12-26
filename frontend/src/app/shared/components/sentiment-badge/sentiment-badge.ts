import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { REVIEW_SENTIMENT_LABELS, ReviewSentiment } from '../../../core/api/review';

const TONES: Readonly<Record<ReviewSentiment, string>> = {
  POSITIVE: 'bg-cedar-100 text-cedar-800',
  NEUTRAL: 'bg-sand-200 text-sand-900',
  NEGATIVE: 'bg-terracotta-100 text-terracotta-900',
};

const ICONS: Readonly<Record<ReviewSentiment, string>> = {
  POSITIVE: '▲',
  NEUTRAL: '●',
  NEGATIVE: '▼',
};

/**
 * Sentiment of a review's comment, determined by the AI (`Positif`, `Neutre`, `Négatif`). Renders nothing while the
 * review is not analysed or has no comment. Colour is never the only cue: the label is always written.
 */
@Component({
  selector: 'mt-sentiment-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sentiment(); as s) {
      <span
        class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
        [class]="tone()"
        [attr.title]="'Sentiment du commentaire estimé par l’IA : ' + label()"
      >
        <span aria-hidden="true" class="text-[0.6rem]">{{ icon() }}</span>
        <span class="sr-only">Sentiment estimé par l’IA : </span>{{ label() }}
      </span>
    }
  `,
})
export class SentimentBadge {
  readonly sentiment = input<ReviewSentiment | null | undefined>(null);

  protected readonly label = computed(() => {
    const s = this.sentiment();
    return s ? REVIEW_SENTIMENT_LABELS[s] : '';
  });
  protected readonly tone = computed(() => {
    const s = this.sentiment();
    return s ? TONES[s] : '';
  });
  protected readonly icon = computed(() => {
    const s = this.sentiment();
    return s ? ICONS[s] : '';
  });
}
