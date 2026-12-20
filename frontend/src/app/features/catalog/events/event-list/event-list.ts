import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EVENT_CATEGORY_LABELS, EventQuery, TravelEvent } from '../../../../core/api/listing';
import { moroccoToday } from '../../shared/catalog-format';
import { ListingService } from '../../data-access/listing.service';
import { CatalogCard } from '../../shared/catalog-card';
import { CatalogFilters } from '../../shared/catalog-filters';
import { catalogList } from '../../shared/catalog-list';
import { CatalogNoun, CatalogResults } from '../../shared/catalog-results';
import { EVENT_URL, eventFacts, eventLink, eventPrice, eventStatus } from '../event-config';

/** Events catalog `/catalog/events` (default: by start date): the URL query params drive the search, filters, sort and pagination. */
@Component({
  selector: 'mt-event-list',
  imports: [RouterLink, CatalogFilters, CatalogResults, CatalogCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="events-title" class="border-b border-sand-200 bg-sand-100">
      <div class="container-page py-12 lg:py-16">
        <p class="text-xs font-semibold tracking-[0.2em] text-terracotta-700 uppercase">Catalogue</p>
        <h1 id="events-title" class="mt-3 text-4xl font-semibold sm:text-5xl">Événements au Maroc</h1>
        <p class="mt-4 max-w-2xl text-lg text-ink-muted">
          Festivals, moussems, concerts et expositions : vivez le Maroc au rythme de ses fêtes.
        </p>
      </div>
    </section>

    <div class="container-page py-10 lg:py-12">
      <p class="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span class="text-ink-muted">Raccourci :</span>
        <a routerLink="." [queryParams]="upcomingParams" queryParamsHandling="merge" class="chip">À venir et en cours</a>
      </p>
      <mt-catalog-filters
        searchLabel="Rechercher un événement"
        [config]="config"
        [params]="list.params()"
        [destinations]="list.destinations()"
        [destinationsUnavailable]="list.destinationsUnavailable()"
        (paramsChange)="list.update($event)"
      />
      <mt-catalog-results
        idPrefix="events"
        [state]="list.state()"
        [page]="list.params().page"
        [hasFilters]="list.hasFilters()"
        [noun]="noun"
        (retry)="list.retry()"
        (resetFilters)="list.resetFilters()"
      >
        <ng-template let-item>
          @let timing = status(item);
          <mt-catalog-card
            [listing]="item"
            [link]="link(item.id)"
            [badge]="badge(item)"
            [facts]="facts(item)"
            [price]="price(item)"
            pricePrefix="Tarif :"
            [status]="timing.label"
            [statusTone]="timing.tone"
          />
        </ng-template>
      </mt-catalog-results>
    </div>
  `,
})
export default class EventList {
  private readonly listings = inject(ListingService);
  private readonly results = viewChild(CatalogResults);

  protected readonly config = EVENT_URL;
  protected readonly noun: CatalogNoun = { singular: 'événement', plural: 'événements', none: 'Aucun événement' };
  protected readonly list = catalogList<TravelEvent>(
    EVENT_URL,
    (query, page) => this.listings.events(query as EventQuery, page),
    () => this.results()?.focus(),
  );

  protected readonly link = eventLink;
  protected readonly facts = eventFacts;
  protected readonly price = eventPrice;
  protected readonly status = eventStatus;
  protected readonly badge = (item: TravelEvent) => EVENT_CATEGORY_LABELS[item.eventCategory];
  /** Shortcut: events still to come or in progress (they end today or later). */
  protected readonly upcomingParams = { from: moroccoToday(), to: null, page: null };
}
