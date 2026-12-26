import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';

import { Restaurant, RestaurantQuery } from '../../../../core/api/listing';
import { ListingService } from '../../data-access/listing.service';
import { CatalogCard } from '../../shared/catalog-card';
import { CatalogFilters } from '../../shared/catalog-filters';
import { catalogList } from '../../shared/catalog-list';
import { CatalogNoun, CatalogResults } from '../../shared/catalog-results';
import { RESTAURANT_URL, restaurantFacts, restaurantLink, restaurantPrice } from '../restaurant-config';

/** Restaurants catalog `/catalog/restaurants`: the URL query params drive the search, filters, sort and pagination. */
@Component({
  selector: 'mt-restaurant-list',
  imports: [CatalogFilters, CatalogResults, CatalogCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="restaurants-title" class="border-b border-sand-200 bg-sand-100">
      <div class="container-page py-12 lg:py-16">
        <p class="text-xs font-semibold tracking-[0.2em] text-terracotta-700 uppercase">Catalogue</p>
        <h1 id="restaurants-title" class="mt-3 text-4xl font-semibold sm:text-5xl">Restaurants au Maroc</h1>
        <p class="mt-4 max-w-2xl text-lg text-ink-muted">
          Tajines, couscous, cuisine de la mer ou tables contemporaines : trouvez où savourer le Maroc.
        </p>
      </div>
    </section>

    <div class="container-page py-10 lg:py-12">
      <mt-catalog-filters
        searchLabel="Rechercher un restaurant"
        [config]="config"
        [params]="list.params()"
        [destinations]="list.destinations()"
        [destinationsUnavailable]="list.destinationsUnavailable()"
        (paramsChange)="list.update($event)"
      />
      <mt-catalog-results
        idPrefix="restaurants"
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
            [badge]="item.cuisine || 'Restaurant'"
            [facts]="facts(item)"
            [price]="price(item)"
            pricePrefix="Prix moyen"
          />
        </ng-template>
      </mt-catalog-results>
    </div>
  `,
})
export default class RestaurantList {
  private readonly listings = inject(ListingService);
  private readonly results = viewChild(CatalogResults);

  protected readonly config = RESTAURANT_URL;
  protected readonly noun: CatalogNoun = { singular: 'restaurant', plural: 'restaurants', none: 'Aucun restaurant' };
  protected readonly list = catalogList<Restaurant>(
    RESTAURANT_URL,
    (query, page) => this.listings.restaurants(query as RestaurantQuery, page),
    () => this.results()?.focus(),
  );

  protected readonly link = restaurantLink;
  protected readonly facts = restaurantFacts;
  protected readonly price = restaurantPrice;
}
