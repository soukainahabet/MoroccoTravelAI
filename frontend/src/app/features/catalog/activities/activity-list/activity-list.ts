import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';

import { Activity, ACTIVITY_CATEGORY_LABELS, ActivityQuery } from '../../../../core/api/listing';
import { formatAmount } from '../../shared/catalog-format';
import { ListingService } from '../../data-access/listing.service';
import { CatalogCard } from '../../shared/catalog-card';
import { CatalogFilters } from '../../shared/catalog-filters';
import { catalogList } from '../../shared/catalog-list';
import { CatalogNoun, CatalogResults } from '../../shared/catalog-results';
import { ACTIVITY_URL, activityFacts, activityLink } from '../activity-config';

/** Activities catalog `/catalog/activities`: the URL query params drive the search, filters, sort and pagination. */
@Component({
  selector: 'mt-activity-list',
  imports: [CatalogFilters, CatalogResults, CatalogCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="activities-title" class="border-b border-sand-200 bg-sand-100">
      <div class="container-page py-12 lg:py-16">
        <p class="text-xs font-semibold tracking-[0.2em] text-terracotta-700 uppercase">Catalogue</p>
        <h1 id="activities-title" class="mt-3 text-4xl font-semibold sm:text-5xl">Activités et visites</h1>
        <p class="mt-4 max-w-2xl text-lg text-ink-muted">
          Excursions, monuments, ateliers d’artisanat ou bien-être : composez vos journées au Maroc.
        </p>
      </div>
    </section>

    <div class="container-page py-10 lg:py-12">
      <mt-catalog-filters
        searchLabel="Rechercher une activité"
        [config]="config"
        [params]="list.params()"
        [destinations]="list.destinations()"
        [destinationsUnavailable]="list.destinationsUnavailable()"
        (paramsChange)="list.update($event)"
      />
      <mt-catalog-results
        idPrefix="activities"
        [state]="list.state()"
        [page]="list.params().page"
        [hasFilters]="list.hasFilters()"
        [noun]="noun"
        (retry)="list.retry()"
        (resetFilters)="list.resetFilters()"
      >
        <ng-template let-item>
          <mt-catalog-card
            [listing]="item"
            [link]="link(item.id)"
            [badge]="badge(item)"
            [facts]="facts(item)"
            [price]="price(item)"
          />
        </ng-template>
      </mt-catalog-results>
    </div>
  `,
})
export default class ActivityList {
  private readonly listings = inject(ListingService);
  private readonly results = viewChild(CatalogResults);

  protected readonly config = ACTIVITY_URL;
  protected readonly noun: CatalogNoun = { singular: 'activité', plural: 'activités', none: 'Aucune activité' };
  protected readonly list = catalogList<Activity>(
    ACTIVITY_URL,
    (query, page) => this.listings.activities(query as ActivityQuery, page),
    () => this.results()?.focus(),
  );

  protected readonly link = activityLink;
  protected readonly facts = activityFacts;
  protected readonly price = (item: Activity) => formatAmount(item.price);
  protected readonly badge = (item: Activity) => ACTIVITY_CATEGORY_LABELS[item.activityCategory];
}
