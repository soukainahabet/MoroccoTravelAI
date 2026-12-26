import type { PhotoCredit } from '../../destinations/photo-credits';

/**
 * Credits of the accommodation photos reused under a free licence (CC BY, CC BY-SA or CC0), all from Wikimedia
 * Commons, selected and checked visually on 2026-12-25 for the 20 accommodations of
 * `backend/morocco-travel-api/data/hebergements/hebergements.json` (same URLs, authors and licences, checked by its
 * import script): 8 show the establishment itself, 12 are marked `representative` (city or
 * surroundings, never another named establishment) and credited as "Photo d'illustration". Each entry matches the
 * photo's exact URL; LallaBaya's photo is not a reusable one and gets no credit (nothing is guessed).
 */
export const ACCOMMODATION_PHOTO_CREDITS: readonly PhotoCredit[] = [
  {
    // Marrakech : La Mamounia
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/4/41/Entr%C3%A9e_de_l%27h%C3%B4tel_La_Mamounia.jpg',
    description: "L'entrée de l'hôtel La Mamounia à Marrakech",
    author: 'martinvarsavsky',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Entr%C3%A9e_de_l%27h%C3%B4tel_La_Mamounia.jpg',
  },
  {
    // Marrakech : Agafay Luxury Camp (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Agafay_Desert%2C_Morocco%2C_20250125_1802_7284.jpg/1280px-Agafay_Desert%2C_Morocco%2C_20250125_1802_7284.jpg',
    description: "Photo d'illustration : le désert d'Agafay, avec le Haut Atlas à l'horizon",
    author: 'Jakub Hałun',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Agafay_Desert,_Morocco,_20250125_1802_7284.jpg',
    representative: true,
  },
  {
    // Fès : Palais Faraj (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Panor%C3%A1mica_de_la_Medina_de_Fez_al-Bali_%28456315843%29.jpg/1280px-Panor%C3%A1mica_de_la_Medina_de_Fez_al-Bali_%28456315843%29.jpg',
    description: "Photo d'illustration : la médina de Fès el-Bali vue depuis un palais du sud-ouest de la ville",
    author: 'Gabi from Alicante, Spain',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Panor%C3%A1mica_de_la_Medina_de_Fez_al-Bali_(456315843).jpg',
    representative: true,
  },
  {
    // Fès : Riad Fes Maya Suite & Spa (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/A_riad_in_Fes.jpg/1280px-A_riad_in_Fes.jpg',
    description: "Photo d'illustration : la cour intérieure d'un riad de Fès",
    author: 'Yair Haklai',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:A_riad_in_Fes.jpg',
    representative: true,
  },
  {
    // Rabat : Hôtel La Tour Hassan Palace (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Avenue_Mohammed_V_Rabat_Marokko.jpg/1280px-Avenue_Mohammed_V_Rabat_Marokko.jpg',
    description: "Photo d'illustration : l'avenue Mohammed V dans la médina de Rabat",
    author: 'Herbert wie',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Avenue_Mohammed_V_Rabat_Marokko.jpg',
    representative: true,
  },
  {
    // Rabat : Riad Kalaa (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/A_street_in_the_old_Medina_of_Rabat_08112020.jpg/1280px-A_street_in_the_old_Medina_of_Rabat_08112020.jpg',
    description: "Photo d'illustration : une ruelle de la médina de Rabat",
    author: 'Yamen',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:A_street_in_the_old_Medina_of_Rabat_08112020.jpg',
    representative: true,
  },
  {
    // Salé : Dawliz Art & Spa (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Marina_Bouregreg_Sal%C3%A9_Sal%C3%A9_Marokko.jpg/1280px-Marina_Bouregreg_Sal%C3%A9_Sal%C3%A9_Marokko.jpg',
    description: "Photo d'illustration : la marina du Bouregreg à Salé",
    author: 'Herbert wie',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Marina_Bouregreg_Sal%C3%A9_Sal%C3%A9_Marokko.jpg',
    representative: true,
  },
  {
    // Casablanca : Hyatt Regency Casablanca
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Hyatt_Regency_Casablanca.jpg/1280px-Hyatt_Regency_Casablanca.jpg',
    description: "La façade de l'hôtel Hyatt Regency à Casablanca",
    author: 'UggBoy♥UggGirl',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Hyatt_Regency_Casablanca.jpg',
  },
  {
    // Casablanca : Melliber Appart Hotel (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Art_deco_building_in_Casablanca.jpg/1280px-Art_deco_building_in_Casablanca.jpg',
    description: "Photo d'illustration : un immeuble Art déco de Casablanca",
    author: 'Oumaima Loudini',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Art_deco_building_in_Casablanca.jpg',
    representative: true,
  },
  {
    // Tanger : Hôtel Continental
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/Hotel_Continental%2C_T%C3%A1nger%2C_Marruecos%2C_2015-12-11%2C_DD_25.JPG/1280px-Hotel_Continental%2C_T%C3%A1nger%2C_Marruecos%2C_2015-12-11%2C_DD_25.JPG',
    description: "L'hôtel Continental au-dessus du port de Tanger",
    author: 'Diego Delso',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Hotel_Continental,_T%C3%A1nger,_Marruecos,_2015-12-11,_DD_25.JPG',
  },
  {
    // Tétouan : Blanco Riad
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Hotel_Blanco_Riad.jpg/1280px-Hotel_Blanco_Riad.jpg',
    description: "L'enseigne du Blanco Riad, maison d'hôtes et restaurant à Tétouan",
    author: 'Rachidourkia',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Hotel_Blanco_Riad.jpg',
  },
  {
    // Chefchaouen : Casa Hassan (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Streets_in_Chefchaouen%2C_2015-11-30-3.jpg/1280px-Streets_in_Chefchaouen%2C_2015-11-30-3.jpg',
    description: "Photo d'illustration : une ruelle bleue de la médina de Chefchaouen",
    author: 'Alexey Komarov',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Streets_in_Chefchaouen,_2015-11-30-3.jpg',
    representative: true,
  },
  {
    // Essaouira : Villa Maroc
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Villa_Maroc_-_panoramio.jpg/1280px-Villa_Maroc_-_panoramio.jpg',
    description: "La terrasse de la Villa Maroc, avec vue sur la baie d'Essaouira",
    author: "Patrick Nouhailler's…",
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Villa_Maroc_-_panoramio.jpg',
  },
  {
    // Essaouira : Atlantic Hostel (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Essaouira_Medina_-_panoramio_%2822%29.jpg/1280px-Essaouira_Medina_-_panoramio_%2822%29.jpg',
    description: "Photo d'illustration : une ruelle de la médina d'Essaouira",
    author: "Patrick Nouhailler's…",
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Essaouira_Medina_-_panoramio_(22).jpg',
    representative: true,
  },
  {
    // Agadir : Hotel Riu Tikida Dunas
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/01-riu-tikida-dunas-agadir-morocco.JPG/1280px-01-riu-tikida-dunas-agadir-morocco.JPG',
    description: "L'hôtel Riu Tikida Dunas et ses jardins à Agadir",
    author: 'Elmschrat',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:01-riu-tikida-dunas-agadir-morocco.JPG',
  },
  {
    // El Jadida : L'Iglesia (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/El_Jadida_DSCF8769.jpg/1280px-El_Jadida_DSCF8769.jpg',
    description: "Photo d'illustration : les remparts de la cité portugaise d'El Jadida, au bastion Saint-Antoine",
    author: 'R Prazeres',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:El_Jadida_DSCF8769.jpg',
    representative: true,
  },
  {
    // Ifrane : Le Chamonix
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Chamonix_hotel.jpg/1280px-Chamonix_hotel.jpg',
    description: "La façade de l'hôtel Le Chamonix à Ifrane, de nuit",
    author: 'Marokistorique',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chamonix_hotel.jpg',
  },
  {
    // Meknès : Hôtel Transatlantique (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Medina%2C_Meknes%2C_Morocco_-_panoramio_%2814%29.jpg/1280px-Medina%2C_Meknes%2C_Morocco_-_panoramio_%2814%29.jpg',
    description: "Photo d'illustration : la cour d'une demeure traditionnelle de la médina de Meknès",
    author: 'Ben Bender',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Medina,_Meknes,_Morocco_-_panoramio_(14).jpg',
    representative: true,
  },
  {
    // Ouarzazate : Dar Daïf
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/L%27entr%C3%A9e_du_Dar_Daif_-_panoramio.jpg/1280px-L%27entr%C3%A9e_du_Dar_Daif_-_panoramio.jpg',
    description: "L'entrée de la kasbah Dar Daïf à Ouarzazate",
    author: 'mcfr',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:L%27entr%C3%A9e_du_Dar_Daif_-_panoramio.jpg',
  },
  {
    // Oujda : Hôtel Atlas Terminus & Spa (photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Oujda_gare_002.JPG/1280px-Oujda_gare_002.JPG',
    description: "Photo d'illustration : la gare d'Oujda, sur la place où se trouve l'hôtel",
    author: 'Moonik',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oujda_gare_002.JPG',
    representative: true,
  },
];
