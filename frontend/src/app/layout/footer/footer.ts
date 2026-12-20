import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Logo } from '../../shared/components/logo/logo';
import { MAIN_NAV, TRAVEL_NAV } from '../navigation';

/** Site footer: brand, secondary navigation and legal/attribution line. */
@Component({
  selector: 'mt-footer',
  imports: [RouterLink, Logo],
  templateUrl: './footer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  protected readonly exploreItems = MAIN_NAV;
  protected readonly travelItems = TRAVEL_NAV;
  protected readonly year = new Date().getFullYear();
}
