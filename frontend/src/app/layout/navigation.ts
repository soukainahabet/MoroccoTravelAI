/** Navigation entries shared by the header and the footer. */
export interface NavItem {
  readonly label: string;
  readonly path: string;
}

/** Public discovery sections, shown in the main navigation. */
export const MAIN_NAV: readonly NavItem[] = [
  { label: 'Destinations', path: '/destinations' },
  { label: 'Hébergements', path: '/catalog/accommodations' },
  { label: 'Restaurants', path: '/catalog/restaurants' },
  { label: 'Activités', path: '/catalog/activities' },
  { label: 'Événements', path: '/catalog/events' },
  { label: 'Carte', path: '/map' },
];

/** Personal travel planning sections (require an account). */
export const TRAVEL_NAV: readonly NavItem[] = [
  { label: 'Assistant IA', path: '/assistant' },
  { label: 'Reconnaître un monument', path: '/landmarks' },
  { label: 'Mes itinéraires', path: '/itineraries' },
  { label: 'Mes favoris', path: '/favorites' },
  { label: 'Mes réservations', path: '/reservations' },
];

/** Entries of the user menu, once signed in. */
export const ACCOUNT_NAV: readonly NavItem[] = [
  { label: 'Mon profil', path: '/account' },
  { label: 'Mes itinéraires', path: '/itineraries' },
  { label: 'Planifier un séjour', path: '/planner/new' },
  { label: 'Assistant IA', path: '/assistant' },
  { label: 'Reconnaître un monument', path: '/landmarks' },
  { label: 'Mes réservations', path: '/reservations' },
  { label: 'Mes favoris', path: '/favorites' },
  { label: 'Notifications', path: '/notifications' },
];

/** Administration entry, added to the user menu for ADMIN accounts only. */
export const ADMIN_NAV_ITEM: NavItem = { label: 'Administration', path: '/admin' };
