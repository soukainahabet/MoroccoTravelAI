import { DestinationSearchQuery } from '../../core/api/destination-search';

/**
 * Static editorial content of the homepage (the dashboard above it reads the API). Photos come from Wikimedia Commons, resized and
 * converted to WebP in public/images/home/; their licences require crediting author, licence and source.
 */

/** Travel themes of the homepage. Editorial grouping, not a backend value: never sent to the API. */
export type TravelTheme = 'culture' | 'nature' | 'adventure' | 'beaches';

export interface ThemeEntry {
  readonly id: TravelTheme;
  readonly label: string;
  readonly description: string;
}

export interface PhotoCredit {
  readonly subject: string;
  readonly author: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly sourceUrl: string;
}

export interface PopularDestination {
  readonly name: string;
  /** Destinations search used by the card link: exact `city` for real cities, partial `name` otherwise. */
  readonly search: DestinationSearchQuery;
  readonly region: string;
  readonly themes: readonly TravelTheme[];
  /** Extra words the homepage search matches (places, activities), besides name, region and description. */
  readonly keywords: readonly string[];
  readonly description: string;
  readonly image: string;
}

export interface ExperienceEntry {
  readonly title: string;
  readonly tag: string;
  readonly description: string;
  /** Where to live it: label and destinations search of the link. */
  readonly place: string;
  readonly search: DestinationSearchQuery;
  readonly image: string;
}

export interface BenefitEntry {
  readonly icon: 'compass' | 'route' | 'map';
  readonly title: string;
  readonly description: string;
}

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const CC_BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr';
const CC_BY_SA_3 = 'https://creativecommons.org/licenses/by-sa/3.0/deed.fr';

export const HERO_IMAGE = {
  src: 'images/home/hero.webp',
  srcset: 'images/home/hero-960.webp 960w, images/home/hero.webp 1600w',
  width: 1600,
  height: 990,
  alt: "Le ksar d'Aït-Ben-Haddou, village fortifié en terre crue au pied du Haut Atlas",
} as const;

export const TRAVEL_THEMES: readonly ThemeEntry[] = [
  { id: 'culture', label: 'Culture', description: 'Médinas classées, palais, kasbahs et savoir-faire artisanal.' },
  { id: 'nature', label: 'Nature', description: 'Montagnes du Rif et de l’Atlas, vallées et grands espaces.' },
  { id: 'adventure', label: 'Aventure', description: 'Bivouac dans les dunes, trek en altitude et vagues de l’Atlantique.' },
  { id: 'beaches', label: 'Plages', description: 'Baies ensoleillées et villes portuaires de la côte atlantique.' },
];

export const POPULAR_DESTINATIONS: readonly PopularDestination[] = [
  {
    name: 'Marrakech',
    search: { city: 'Marrakech' },
    region: 'Marrakech-Safi',
    themes: ['culture'],
    keywords: ['médina', 'souks', 'Jemaa el-Fna', 'Majorelle', 'riad', 'ville impériale'],
    description:
      'La ville ocre : place Jemaa el-Fna, souks animés, jardin Majorelle et riads au cœur de la médina.',
    image: 'images/home/marrakech.webp',
  },
  {
    name: 'Chefchaouen',
    search: { city: 'Chefchaouen' },
    region: 'Tanger-Tétouan-Al Hoceïma',
    themes: ['culture', 'nature'],
    keywords: ['ville bleue', 'médina', 'Rif', 'montagne', 'randonnée'],
    description: 'La perle bleue du Rif : ruelles azur, montagnes environnantes et atmosphère paisible.',
    image: 'images/home/chefchaouen.webp',
  },
  {
    name: 'Fès',
    search: { city: 'Fès' },
    region: 'Fès-Meknès',
    themes: ['culture'],
    keywords: ['médina', 'UNESCO', 'tanneries', 'artisanat', 'ville impériale'],
    description: "Fès el-Bali, médina classée à l'UNESCO, ses tanneries et son artisanat millénaire.",
    image: 'images/home/fes.webp',
  },
  {
    name: 'Essaouira',
    search: { city: 'Essaouira' },
    region: 'Marrakech-Safi',
    themes: ['culture', 'beaches'],
    keywords: ['océan', 'plage', 'remparts', 'port', 'kitesurf', 'médina', 'UNESCO'],
    description: 'Remparts face à l’océan, port de pêche animé et longue plage battue par les alizés.',
    image: 'images/home/category-beaches.webp',
  },
  {
    name: 'Rabat',
    search: { city: 'Rabat' },
    region: 'Rabat-Salé-Kénitra',
    themes: ['culture'],
    keywords: ['capitale', 'kasbah', 'Oudayas', 'océan', 'ville impériale'],
    description: 'Capitale élégante : kasbah des Oudayas, tour Hassan et promenades au bord de l’Atlantique.',
    image: 'images/home/category-cities.webp',
  },
  {
    name: 'Agadir',
    search: { city: 'Agadir' },
    region: 'Souss-Massa',
    themes: ['beaches', 'adventure'],
    keywords: ['plage', 'surf', 'Taghazout', 'océan', 'soleil'],
    description: "Une longue baie de sable sur l'Atlantique, le soleil toute l'année et le surf à Taghazout.",
    image: 'images/home/agadir.webp',
  },
  {
    name: 'Merzouga',
    search: { city: 'Merzouga' },
    region: 'Drâa-Tafilalet',
    themes: ['adventure', 'nature'],
    keywords: ['désert', 'Sahara', 'dunes', 'Erg Chebbi', 'bivouac', 'dromadaire'],
    description: "Porte du Sahara : dunes de l'Erg Chebbi, nuits en bivouac et levers de soleil inoubliables.",
    image: 'images/home/merzouga.webp',
  },
  {
    name: 'Toubkal',
    search: { name: 'Toubkal' },
    region: 'Haut Atlas · Marrakech-Safi',
    themes: ['nature', 'adventure'],
    keywords: ['montagne', 'Atlas', 'trek', 'randonnée', 'sommet', 'Imlil', 'villages berbères'],
    description: 'Le plus haut sommet d’Afrique du Nord (4 167 m), ses vallées et ses villages berbères.',
    image: 'images/home/category-mountains.webp',
  },
];

export const EXPERIENCES: readonly ExperienceEntry[] = [
  {
    title: 'Une nuit en bivouac',
    tag: 'Désert',
    description: 'Rejoindre le camp à dos de dromadaire, dîner sous la tente et voir le soleil se lever sur les dunes.',
    place: 'Merzouga',
    search: { city: 'Merzouga' },
    image: 'images/home/category-desert.webp',
  },
  {
    title: 'Séjourner dans un riad',
    tag: 'Art de vivre',
    description: 'Patio, fontaine et terrasse sur les toits : la maison traditionnelle au cœur de la médina.',
    place: 'Essaouira',
    search: { city: 'Essaouira' },
    image: 'images/home/experience-accommodation.webp',
  },
  {
    title: 'Goûter la cuisine marocaine',
    tag: 'Gastronomie',
    description: 'Tajines mijotés, couscous du vendredi et cuisine de rue sur la place Jemaa el-Fna.',
    place: 'Marrakech',
    search: { city: 'Marrakech' },
    image: 'images/home/experience-restaurants.webp',
  },
  {
    title: 'Randonner dans le Haut Atlas',
    tag: 'Randonnée',
    description: 'Sentiers muletiers, villages en terre et panoramas depuis les cols au-dessus d’Imlil.',
    place: 'Toubkal',
    search: { name: 'Toubkal' },
    image: 'images/home/experience-activities.webp',
  },
];

export const BENEFITS: readonly BenefitEntry[] = [
  {
    icon: 'compass',
    title: 'Découverte intelligente',
    description:
      'Recherchez par ville, région ou type de voyage et consultez la météo à 7 jours avant de choisir votre destination.',
  },
  {
    icon: 'route',
    title: 'Itinéraires personnalisés',
    description:
      "Composez votre voyage étape par étape : destinations, hébergements et activités, dans l'ordre qui vous convient.",
  },
  {
    icon: 'map',
    title: 'Exploration simplifiée',
    description:
      'Hébergements, restaurants, activités et événements réunis par destination, avec les avis des voyageurs.',
  },
];

export const PHOTO_CREDITS: readonly PhotoCredit[] = [
  {
    subject: "Ksar d'Aït-Ben-Haddou",
    author: 'Petar Milošević',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Ksar_A%C3%AFt_Benhaddou,_Marocco_(%D8%A3%D9%8A%D8%AA_%D8%A8%D9%86_%D8%AD%D8%AF%D9%88%D8%8C_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8,_%E2%B4%B0%E2%B5%A2%E2%B5%9C_%E2%B5%83%E2%B4%B0%E2%B4%B7%E2%B4%B7%E2%B5%93).jpg`,
  },
  {
    subject: 'Place Jemaa el-Fna, Marrakech',
    author: 'Jakub Hałun',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.fr',
    sourceUrl: `${COMMONS}Jamaa_El_Fna,_Marrakesh,_Morocco,_20250124_1804_7017.jpg`,
  },
  {
    subject: 'Chefchaouen',
    author: 'Badr Rachadi',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Chefchaouen-blue-city-during-thesunset.jpg`,
  },
  {
    subject: 'Tannerie Chouara, Fès',
    author: 'Houssain tork',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Chouara_Tannery.jpg`,
  },
  {
    subject: "Plage d'Agadir",
    author: 'Ideophagous',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr',
    sourceUrl: `${COMMONS}Plage_d%27Agadir_-_from_Dunes_d%27Or_hotel_1.jpg`,
  },
  {
    subject: 'Erg Chebbi, Merzouga',
    author: 'Thomas Fuhrmann',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Erg_Chebbi_sunset.jpg`,
  },
  {
    subject: 'Kasbah des Oudayas, Rabat',
    author: 'Petar Milošević',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Fortifications_of_Rabat,_Kasbah_Udayas_(%D8%A3%D8%B3%D9%88%D8%A7%D8%B1_%D8%A7%D9%84%D8%B1%D8%A8%D8%A7%D8%B7).jpg`,
  },
  {
    subject: "Côte d'Essaouira",
    author: 'Adam Harangozó',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Essaouira_beach_03.jpg`,
  },
  {
    subject: 'Massif du Toubkal',
    author: 'ThartmannWiki',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}View_from_Toubkal_west_flank.jpg`,
  },
  {
    subject: "Caravane dans l'Erg Chebbi",
    author: 'Johannes K Becker',
    license: 'CC BY-SA 3.0',
    licenseUrl: CC_BY_SA_3,
    sourceUrl: `${COMMONS}Camel_Tour_on_Erg_Chebbi_riding_across_the_dunes.jpg`,
  },
  {
    subject: 'Riad du Figuier, Essaouira',
    author: 'Viault',
    license: 'CC BY-SA 3.0',
    licenseUrl: CC_BY_SA_3,
    sourceUrl: `${COMMONS}Riad_du_Figuier_courtyard_-_Essaouira_188.jpg`,
  },
  {
    subject: 'Tajine marocain',
    author: 'Houssain tork',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Tajine_Moroccan.jpg`,
  },
  {
    subject: 'Randonneurs au Jebel Toubkal',
    author: 'Kurinurm',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: `${COMMONS}Jebel_Toubkal_and_a_group_of_hikers.jpg`,
  },
];
