import { ACCOMMODATION_PHOTO_CREDITS } from '../catalog/accommodations/accommodation-photo-credits';
import { LISTING_PHOTO_CREDITS } from '../catalog/shared/listing-photo-credits';

/**
 * Credits of the destination photos reused from Wikimedia Commons under a free licence (CC BY, CC BY-SA).
 * `photoCreditFor` also knows the activity and restaurant photos (`LISTING_PHOTO_CREDITS`) and the accommodation
 * photos (`ACCOMMODATION_PHOTO_CREDITS`).
 * The licence requires showing the author, the licence with its link and the source: every photo stored in a
 * destination's `imageUrl` comes with its entry here (same data as
 * `backend/morocco-travel-api/data/photos-destinations/photos-destinations.json`, collected on 2026-12-25).
 */
export interface PhotoCredit {
  /** Exact image URL, as stored in the destination's or listing's `imageUrl` (Wikimedia thumbnail). */
  readonly imageUrl: string;
  /** What the photo shows, in French: alternative text of the image. */
  readonly description: string;
  readonly author: string;
  /** Short licence name, e.g. "CC BY-SA 4.0" or "CC0". */
  readonly license: string;
  readonly licenseUrl: string;
  /** Source page (Commons file page or Flickr photo page): original file, full author and licence details. */
  readonly sourceUrl: string;
  /**
   * Set when no free photo of the place itself exists: the photo shows its city, its surroundings or its kind of
   * cuisine or activity, and is announced as a "Photo d'illustration" wherever it is credited.
   */
  readonly representative?: true;
}

export const PHOTO_CREDITS: readonly PhotoCredit[] = [
  {
    // Rabat : Kasbah des Oudaias P1060356.JPG
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Kasbah_des_Oudaias_P1060356.JPG/1280px-Kasbah_des_Oudaias_P1060356.JPG',
    description: 'La kasbah des Oudayas au-dessus de l\'embouchure du Bouregreg',
    author: 'Pline',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kasbah_des_Oudaias_P1060356.JPG',
  },
  {
    // Salé : Salé mosque DSCF6808.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Sal%C3%A9_mosque_DSCF6808.jpg/1280px-Sal%C3%A9_mosque_DSCF6808.jpg',
    description: 'La Grande Mosquée de Salé vue depuis la médersa voisine',
    author: 'R Prazeres',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sal%C3%A9_mosque_DSCF6808.jpg',
  },
  {
    // Casablanca : مسجد الحسن الثاني.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/%D9%85%D8%B3%D8%AC%D8%AF_%D8%A7%D9%84%D8%AD%D8%B3%D9%86_%D8%A7%D9%84%D8%AB%D8%A7%D9%86%D9%8A.jpg/1280px-%D9%85%D8%B3%D8%AC%D8%AF_%D8%A7%D9%84%D8%AD%D8%B3%D9%86_%D8%A7%D9%84%D8%AB%D8%A7%D9%86%D9%8A.jpg',
    description: 'La mosquée Hassan II au bord de l\'océan, vue depuis la corniche',
    author: 'RIM 75',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D9%85%D8%B3%D8%AC%D8%AF_%D8%A7%D9%84%D8%AD%D8%B3%D9%86_%D8%A7%D9%84%D8%AB%D8%A7%D9%86%D9%8A.jpg',
  },
  {
    // Fès : Medina of Fes, Marocco.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Medina_of_Fes%2C_Marocco.jpg/1280px-Medina_of_Fes%2C_Marocco.jpg',
    description: 'Les toits de la médina de Fès el-Bali',
    author: 'Petar Milošević',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Medina_of_Fes,_Marocco.jpg',
  },
  {
    // Meknès : Meknes.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Meknes.jpg/1280px-Meknes.jpg',
    description: 'La médina de Meknès et ses remparts',
    author: 'Bernard Gagnon',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Meknes.jpg',
  },
  {
    // Marrakech : Djemaa el Fna, evening.JPG
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Djemaa_el_Fna%2C_evening.JPG/1280px-Djemaa_el_Fna%2C_evening.JPG',
    description: 'La place Jemaa el-Fna en fin de journée, la Koutoubia au loin',
    author: 'Donar Reiskoffer',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Djemaa_el_Fna,_evening.JPG',
  },
  {
    // Tanger : Tangier - 44699733295.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Tangier_-_44699733295.jpg/1280px-Tangier_-_44699733295.jpg',
    description: 'Tanger et son port vus depuis les hauteurs',
    author: 'Mike McBey',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tangier_-_44699733295.jpg',
  },
  {
    // Chefchaouen : Chefcha'ouen City , Morocco.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Chefcha%27ouen_City_%2C_Morocco.jpg/1280px-Chefcha%27ouen_City_%2C_Morocco.jpg',
    description: 'Les maisons bleues de Chefchaouen au pied du Rif',
    author: 'Ismailbrk',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chefcha%27ouen_City_,_Morocco.jpg',
  },
  {
    // Essaouira : Ramparts of Essaouira.JPG
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Ramparts_of_Essaouira.JPG/1280px-Ramparts_of_Essaouira.JPG',
    description: 'Les remparts d\'Essaouira face à l\'Atlantique',
    author: 'Kayaky',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ramparts_of_Essaouira.JPG',
  },
  {
    // Agadir : Agadir Areal view cropped.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Agadir_Areal_view_cropped.jpg/1280px-Agadir_Areal_view_cropped.jpg',
    description: 'La baie d\'Agadir, sa plage et sa marina vues d\'en haut',
    author: 'Marco Riss',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Agadir_Areal_view_cropped.jpg',
  },
  {
    // Ouarzazate : Kasbah Taourirt in Ouarzazate 2011.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Kasbah_Taourirt_in_Ouarzazate_2011.jpg/1280px-Kasbah_Taourirt_in_Ouarzazate_2011.jpg',
    description: 'La kasbah de Taourirt à Ouarzazate',
    author: 'Bjørn Christian Tørrissen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kasbah_Taourirt_in_Ouarzazate_2011.jpg',
  },
  {
    // Ifrane : سبع إيفران.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/%D8%B3%D8%A8%D8%B9_%D8%A5%D9%8A%D9%81%D8%B1%D8%A7%D9%86.jpg/1280px-%D8%B3%D8%A8%D8%B9_%D8%A5%D9%8A%D9%81%D8%B1%D8%A7%D9%86.jpg',
    description: 'Le lion de pierre, emblème du centre-ville d\'Ifrane',
    author: 'Ideophagous',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D8%B3%D8%A8%D8%B9_%D8%A5%D9%8A%D9%81%D8%B1%D8%A7%D9%86.jpg',
  },
  {
    // Tétouan : 1 ساحة الفدان الجديدة.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/1_%D8%B3%D8%A7%D8%AD%D8%A9_%D8%A7%D9%84%D9%81%D8%AF%D8%A7%D9%86_%D8%A7%D9%84%D8%AC%D8%AF%D9%8A%D8%AF%D8%A9.jpg/1280px-1_%D8%B3%D8%A7%D8%AD%D8%A9_%D8%A7%D9%84%D9%81%D8%AF%D8%A7%D9%86_%D8%A7%D9%84%D8%AC%D8%AF%D9%8A%D8%AF%D8%A9.jpg',
    description: 'La médina blanche de Tétouan sous les murs de la kasbah',
    author: 'Bkajji',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:1_%D8%B3%D8%A7%D8%AD%D8%A9_%D8%A7%D9%84%D9%81%D8%AF%D8%A7%D9%86_%D8%A7%D9%84%D8%AC%D8%AF%D9%8A%D8%AF%D8%A9.jpg',
  },
  {
    // El Jadida : Mazagan2-CCBY.jpg
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/06/Mazagan2-CCBY.jpg',
    description: 'Les remparts de la cité portugaise de Mazagan',
    author: 'Rui Ornelas',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mazagan2-CCBY.jpg',
  },
  {
    // Oujda : Bab Sidi Aissa Oujda Brahim FARAJI 2.jpg
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Bab_Sidi_Aissa_Oujda_Brahim_FARAJI_2.jpg/1280px-Bab_Sidi_Aissa_Oujda_Brahim_FARAJI_2.jpg',
    description: 'La porte Bab Sidi Aïssa dans les remparts d\'Oujda',
    author: 'Farajiibrahim',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bab_Sidi_Aissa_Oujda_Brahim_FARAJI_2.jpg',
  },
];

/** Same normalisation as the displayed URL (`URL.href`), so that equivalent spellings match. */
function normalizedUrl(url: string): string | null {
  try {
    return new URL(url.trim()).href;
  } catch {
    return null;
  }
}

const CREDITS_BY_URL = new Map(
  [...PHOTO_CREDITS, ...LISTING_PHOTO_CREDITS, ...ACCOMMODATION_PHOTO_CREDITS].map((credit) => [
    normalizedUrl(credit.imageUrl),
    credit,
  ]),
);

/** Credit of a known destination or listing photo, or `null` for any other URL (nothing is guessed). */
export function photoCreditFor(url: string | null | undefined): PhotoCredit | null {
  if (!url?.trim()) {
    return null;
  }
  const key = normalizedUrl(url);
  return key === null ? null : (CREDITS_BY_URL.get(key) ?? null);
}
