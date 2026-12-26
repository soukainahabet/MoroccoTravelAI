import type { PhotoCredit } from '../../destinations/photo-credits';

/**
 * Credits of the activity and restaurant photos reused under a free licence (CC BY, CC BY-SA or CC0), selected and
 * checked on 2026-12-25: 55 from Wikimedia Commons, then 4 restaurant photos from Flickr (licence read from Flickr's
 * own metadata, each photo checked visually): 3 under CC BY 2.0 and one, Bab Ssour, under CC BY-NC 2.0, accepted only
 * because the project is academic and non-commercial (see its note). Last, 12 photos so that no published place is left
 * without one: 3 of the place itself (Taros, the Grande mosquée d'Oujda, Ifrane National Park, from Commons), the
 * Sacré-Cœur from Flickr (CC BY-NC 4.0, same note as Bab Ssour), and 8 marked `representative` (city, surroundings,
 * cuisine or landscape of the activity, never another named place), credited as "Photo d'illustration". Flickr photos are linked at their 1024 px size, unchanged
 * (the Wikimedia resizing does not apply to them). Each entry matches the photo's exact URL; a listing
 * whose `imageUrl` is not listed here gets no credit (nothing is guessed), and a listing without a free photo keeps
 * the zellige pattern. Photos are shown unmodified (only scaled or cropped by the layout), as the licences allow.
 */
export const LISTING_PHOTO_CREDITS: readonly PhotoCredit[] = [
  {
    // Agadir : Agadir Oufella
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Agadir_ruines_Kasbah_0001.JPG/1280px-Agadir_ruines_Kasbah_0001.JPG',
    description: "Les remparts en ruine de la kasbah d'Agadir Oufella",
    author: 'Daniel*D',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Agadir_ruines_Kasbah_0001.JPG',
  },
  {
    // Casablanca : Mosquée Hassan II
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Sunshine_on_mosque_Hassan_II_in_Casablanca%2C_Morocco_-_Flickr_-_Milamber%27s_portfolio.jpg/1280px-Sunshine_on_mosque_Hassan_II_in_Casablanca%2C_Morocco_-_Flickr_-_Milamber%27s_portfolio.jpg',
    description: 'La mosquée Hassan II au lever du soleil',
    author: "Milamber's portfolio",
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Sunshine_on_mosque_Hassan_II_in_Casablanca,_Morocco_-_Flickr_-_Milamber%27s_portfolio.jpg',
  },
  {
    // Casablanca : Musée du Judaïsme marocain
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/9/98/Jewish_Museum_of_Casablanca_Morocco.jpg',
    description: "Une vitrine d'objets du musée du Judaïsme marocain",
    author: 'dlisbona',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Jewish_Museum_of_Casablanca_Morocco.jpg',
  },
  {
    // Casablanca : Parc de la Ligue arabe
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Parc_de_la_Ligue_Arabe_Avenue.JPG/1280px-Parc_de_la_Ligue_Arabe_Avenue.JPG',
    description: 'Une allée bordée de palmiers dans le parc de la Ligue arabe',
    author: 'Abdul-Jawad Elhusuni (عبدالجواد الحسوني)',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Parc_de_la_Ligue_Arabe_Avenue.JPG',
  },
  {
    // Casablanca : Rick's Café
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Rick%27s_Cafe_%28of_movie_fame%29_in_Casablanca%2C_Morocco_-_panoramio.jpg/1280px-Rick%27s_Cafe_%28of_movie_fame%29_in_Casablanca%2C_Morocco_-_panoramio.jpg',
    description: "La façade blanche du Rick's Café, adossée aux remparts de l'ancienne médina",
    author: 'David Broad',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Rick%27s_Cafe_(of_movie_fame)_in_Casablanca,_Morocco_-_panoramio.jpg',
  },
  {
    // Chefchaouen : Kasbah de Chefchaouen
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Kasbah-de-chefchaouen-in-chefchaouen-morocco.jpg/1280px-Kasbah-de-chefchaouen-in-chefchaouen-morocco.jpg',
    description: 'Les murailles ocre de la kasbah sur la place Outa el-Hammam',
    author: 'Badr Rachadi',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Kasbah-de-chefchaouen-in-chefchaouen-morocco.jpg',
  },
  {
    // Chefchaouen : Médina de Chefchaouen
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Street_in_the_city_of_Chefchaouen_37878.jpg/1280px-Street_in_the_city_of_Chefchaouen_37878.jpg',
    description: 'Une ruelle bleue de la médina de Chefchaouen',
    author: 'Buiobuione',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Street_in_the_city_of_Chefchaouen_37878.jpg',
  },
  {
    // El Jadida : Cité portugaise de Mazagan
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Forteresse_Jadida_03.JPG/1280px-Forteresse_Jadida_03.JPG',
    description: "Les remparts de la cité portugaise au bord de l'océan",
    author: 'M. Rais',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Forteresse_Jadida_03.JPG',
  },
  {
    // El Jadida : Citerne portugaise
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/La_Citerne_portugaise.jpg/1280px-La_Citerne_portugaise.jpg',
    description: "Les voûtes de la citerne portugaise qui se reflètent dans l'eau",
    author: 'Guilandre',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:La_Citerne_portugaise.jpg',
  },
  {
    // Essaouira : Médina d'Essaouira
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/M%C3%A9dina_d%27Essaouira_%28ancienne_Mogador%29_8.jpg/1280px-M%C3%A9dina_d%27Essaouira_%28ancienne_Mogador%29_8.jpg',
    description: "Une porte de la médina d'Essaouira entre murs blancs et volets bleus",
    author: 'Mounir Neddi',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:M%C3%A9dina_d%27Essaouira_(ancienne_Mogador)_8.jpg',
  },
  {
    // Essaouira : Sqala de la Kasbah
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Skala_de_Ville.jpg/1280px-Skala_de_Ville.jpg',
    description: "Les canons alignés sur la Sqala de la Kasbah face à l'océan",
    author: 'Jerzy Strzelecki',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Skala_de_Ville.jpg',
  },
  {
    // Essaouira : Sqala du Port
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Skala_du_Port_%28js%29.jpg/1280px-Skala_du_Port_%28js%29.jpg',
    description: 'La tour de la Sqala du Port et ses remparts',
    author: 'Jerzy Strzelecki',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Skala_du_Port_(js).jpg',
  },
  {
    // Fès : Al Quaraouiyine
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Qarawiyyin_Mosque_DSCF4227.jpg/1280px-Qarawiyyin_Mosque_DSCF4227.jpg',
    description: 'Les toits de tuiles vertes de la mosquée Al Quaraouiyine',
    author: 'R Prazeres',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Qarawiyyin_Mosque_DSCF4227.jpg',
  },
  {
    // Fès : Bab Boujloud
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Fes_Bab_Bou_Jeloud_2011.jpg/1280px-Fes_Bab_Bou_Jeloud_2011.jpg',
    description: 'La porte Bab Boujloud et ses faïences bleues',
    author: 'Bjørn Christian Tørrissen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fes_Bab_Bou_Jeloud_2011.jpg',
  },
  {
    // Fès : Fondouk Nejjarine
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/Fondouk_el-Nejjarine_%28Old_name-_Fes_%285364129707%29%29.jpg/1280px-Fondouk_el-Nejjarine_%28Old_name-_Fes_%285364129707%29%29.jpg',
    description: 'Les galeries en bois sculpté du fondouk Nejjarine',
    author: 'Michal Osmenda from Brussels, Belgium',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Fondouk_el-Nejjarine_(Old_name-_Fes_(5364129707)).jpg',
  },
  {
    // Fès : Médersa Attarine
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Al-Attarine_Madrasa_IMG_5566_%2818311710805%29.jpg/1280px-Al-Attarine_Madrasa_IMG_5566_%2818311710805%29.jpg',
    description: 'La cour de la médersa Attarine et ses façades sculptées',
    author: 'tinman6',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Al-Attarine_Madrasa_IMG_5566_(18311710805).jpg',
  },
  {
    // Fès : Médersa Bou Inania
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Bou_Inania_Madrasa_2011.jpg/1280px-Bou_Inania_Madrasa_2011.jpg',
    description: 'La cour de la médersa Bou Inania',
    author: 'Bjørn Christian Tørrissen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bou_Inania_Madrasa_2011.jpg',
  },
  {
    // Fès : Médina de Fès
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/%22Einer_der_lebendigsten_M%C3%A4rkte_der_Welt%22._06.jpg/1280px-%22Einer_der_lebendigsten_M%C3%A4rkte_der_Welt%22._06.jpg',
    description: 'Une rue commerçante de la médina de Fès',
    author: 'Holger Uwe Schmitt',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:%22Einer_der_lebendigsten_M%C3%A4rkte_der_Welt%22._06.jpg',
  },
  {
    // Fès : Tannerie Chouara
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Leather_tanning%2C_Fes.jpg/1280px-Leather_tanning%2C_Fes.jpg',
    description: 'Les cuves de teinture de la tannerie Chouara',
    author: 'Bernard Gagnon',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Leather_tanning,_Fes.jpg',
  },
  {
    // Ifrane : Lac Daït Aoua
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Dait_Aoua%2C_Morocco..jpg/1280px-Dait_Aoua%2C_Morocco..jpg',
    description: 'Le lac Daït Aoua entouré de collines',
    author: 'GuHKS',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Dait_Aoua,_Morocco..jpg',
  },
  {
    // Marrakech : Jardin Majorelle
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Le_jardin_des_majorelle_16.JPG/1280px-Le_jardin_des_majorelle_16.JPG',
    description: 'La villa bleue du jardin Majorelle entre cactus et palmiers',
    author: 'Viault',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Le_jardin_des_majorelle_16.JPG',
  },
  {
    // Marrakech : Médersa Ben Youssef
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/Medersa-Ben-Youssef-01.jpg/1280px-Medersa-Ben-Youssef-01.jpg',
    description: 'Le bassin de la cour de la médersa Ben Youssef',
    author: 'Lundeux',
    license: 'CC BY-SA 2.5',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.5/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Medersa-Ben-Youssef-01.jpg',
  },
  {
    // Marrakech : Mosquée Koutoubia
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Mosqu%C3%A9e_de_la_Koutoubia_-_marakesh.jpg/1280px-Mosqu%C3%A9e_de_la_Koutoubia_-_marakesh.jpg',
    description: 'Le minaret de la Koutoubia',
    author: 'Baca12',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Mosqu%C3%A9e_de_la_Koutoubia_-_marakesh.jpg',
  },
  {
    // Marrakech : Palais de la Bahia
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Bahia_Palace_large_court.jpg/1280px-Bahia_Palace_large_court.jpg',
    description: 'La grande cour du palais de la Bahia',
    author: 'Val Traveler',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bahia_Palace_large_court.jpg',
  },
  {
    // Marrakech : Palais El Badi
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Badi%2C_pal%C3%A1c%2C_Marr%C3%A1ke%C5%A1%2C_2025_%2810%29.jpg/1280px-Badi%2C_pal%C3%A1c%2C_Marr%C3%A1ke%C5%A1%2C_2025_%2810%29.jpg',
    description: 'Les murailles et les orangers du palais El Badi',
    author: 'Draceane',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Badi,_pal%C3%A1c,_Marr%C3%A1ke%C5%A1,_2025_(10).jpg',
  },
  {
    // Marrakech : Place Jemaa el-Fna
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/2016-01-07_17-46-58_ILCE-6000_DSC02311_%2845792448444%29.jpg/1280px-2016-01-07_17-46-58_ILCE-6000_DSC02311_%2845792448444%29.jpg',
    description: "La place Jemaa el-Fna vue d'en haut, avec ses étals",
    author: 'Miguel Discart',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:2016-01-07_17-46-58_ILCE-6000_DSC02311_(45792448444).jpg',
  },
  {
    // Marrakech : Tombeaux saadiens
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Innenhof_der_Saadier-Gr%C3%A4ber%2C_Marrakesch_-_panoramio.jpg/1280px-Innenhof_der_Saadier-Gr%C3%A4ber%2C_Marrakesch_-_panoramio.jpg',
    description: 'Le jardin et les mausolées des tombeaux saadiens',
    author: 'Martin Furtschegger',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Innenhof_der_Saadier-Gr%C3%A4ber,_Marrakesch_-_panoramio.jpg',
  },
  {
    // Meknès : Bab Mansour
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Bab_Mansour_gate.jpg/1280px-Bab_Mansour_gate.jpg',
    description: 'La porte monumentale Bab Mansour',
    author: 'Jerzy Strzelecki',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bab_Mansour_gate.jpg',
  },
  {
    // Meknès : Heri es-Souani
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/Royal_stables%2C_Meknes.jpg/1280px-Royal_stables%2C_Meknes.jpg',
    description: 'Les greniers voûtés de Heri es-Souani',
    author: 'Bernard Gagnon',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Royal_stables,_Meknes.jpg',
  },
  {
    // Meknès : Mausolée de Moulay Ismaïl
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/%D8%B6%D8%B1%D9%8A%D8%AD_%D8%A7%D9%84%D8%B3%D9%84%D8%B7%D8%A7%D9%86_%D8%A7%D9%84%D9%85%D9%88%D9%84%D9%89_%D8%A5%D8%B3%D9%85%D8%A7%D8%B9%D9%8A%D9%84.jpg/1280px-%D8%B6%D8%B1%D9%8A%D8%AD_%D8%A7%D9%84%D8%B3%D9%84%D8%B7%D8%A7%D9%86_%D8%A7%D9%84%D9%85%D9%88%D9%84%D9%89_%D8%A5%D8%B3%D9%85%D8%A7%D8%B9%D9%8A%D9%84.jpg',
    description: 'La salle du tombeau de Moulay Ismaïl',
    author: 'Sabora99',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:%D8%B6%D8%B1%D9%8A%D8%AD_%D8%A7%D9%84%D8%B3%D9%84%D8%B7%D8%A7%D9%86_%D8%A7%D9%84%D9%85%D9%88%D9%84%D9%89_%D8%A5%D8%B3%D9%85%D8%A7%D8%B9%D9%8A%D9%84.jpg',
  },
  {
    // Meknès : Place Lahdim
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Place_hedim_DSCF5775.jpg/1280px-Place_hedim_DSCF5775.jpg',
    description: 'La place Lahdim face à Bab Mansour',
    author: 'Robert Prazeres',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Place_hedim_DSCF5775.jpg',
  },
  {
    // Meknès : Site archéologique de Volubilis
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Volubilis_1990.jpg/1280px-Volubilis_1990.jpg',
    description: 'Les colonnes romaines de Volubilis',
    author: 'Chrisi1964',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Volubilis_1990.jpg',
  },
  {
    // Ouarzazate : Kasbah de Taourirt
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Ksar_of_Taourirt%2C_Ouarzazate%2C_Morocco_%28%D9%82%D8%B5%D8%A8%D8%A9_%D8%AA%D8%A7%D9%88%D8%B1%D9%8A%D8%B1%D8%AA%2C_%E2%B5%9C%E2%B4%B0%E2%B5%A1%E2%B5%94%E2%B5%89%E2%B5%94%E2%B5%9C%29.jpg/1280px-Ksar_of_Taourirt%2C_Ouarzazate%2C_Morocco_%28%D9%82%D8%B5%D8%A8%D8%A9_%D8%AA%D8%A7%D9%88%D8%B1%D9%8A%D8%B1%D8%AA%2C_%E2%B5%9C%E2%B4%B0%E2%B5%A1%E2%B5%94%E2%B5%89%E2%B5%94%E2%B5%9C%29.jpg',
    description: 'La kasbah de Taourirt au milieu des palmiers',
    author: 'Petar Milošević',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Ksar_of_Taourirt,_Ouarzazate,_Morocco_(%D9%82%D8%B5%D8%A8%D8%A9_%D8%AA%D8%A7%D9%88%D8%B1%D9%8A%D8%B1%D8%AA,_%E2%B5%9C%E2%B4%B0%E2%B5%A1%E2%B5%94%E2%B5%89%E2%B5%94%E2%B5%9C).jpg',
  },
  {
    // Ouarzazate : Kasbah de Tifoultoute
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Morocco%2C_Souss-Massa-Draa_Region%2C_Ouarzazate_Province%2C_Kasbah_Tifoultoute.JPG/1280px-Morocco%2C_Souss-Massa-Draa_Region%2C_Ouarzazate_Province%2C_Kasbah_Tifoultoute.JPG',
    description: 'La kasbah de Tifoultoute au-dessus de la palmeraie',
    author: 'Vincent van Zeijst',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Morocco,_Souss-Massa-Draa_Region,_Ouarzazate_Province,_Kasbah_Tifoultoute.JPG',
  },
  {
    // Ouarzazate : Ksar d'Aït-ben-Haddou
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Ksar_A%C3%AFt_Benhaddou%2C_Marocco_%28%D8%A3%D9%8A%D8%AA_%D8%A8%D9%86_%D8%AD%D8%AF%D9%88%D8%8C_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8%2C_%E2%B4%B0%E2%B5%A2%E2%B5%9C_%E2%B5%83%E2%B4%B0%E2%B4%B7%E2%B4%B7%E2%B5%93%29.jpg/1280px-Ksar_A%C3%AFt_Benhaddou%2C_Marocco_%28%D8%A3%D9%8A%D8%AA_%D8%A8%D9%86_%D8%AD%D8%AF%D9%88%D8%8C_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8%2C_%E2%B4%B0%E2%B5%A2%E2%B5%9C_%E2%B5%83%E2%B4%B0%E2%B4%B7%E2%B4%B7%E2%B5%93%29.jpg',
    description: "Le ksar d'Aït-ben-Haddou à flanc de colline",
    author: 'Petar Milošević',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Ksar_A%C3%AFt_Benhaddou,_Marocco_(%D8%A3%D9%8A%D8%AA_%D8%A8%D9%86_%D8%AD%D8%AF%D9%88%D8%8C_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8,_%E2%B4%B0%E2%B5%A2%E2%B5%9C_%E2%B5%83%E2%B4%B0%E2%B4%B7%E2%B4%B7%E2%B5%93).jpg',
  },
  {
    // Ouarzazate : Studios Atlas
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Atlas_Corporation_Studios-Ouarzazate.jpg/1280px-Atlas_Corporation_Studios-Ouarzazate.jpg',
    description: 'Un décor égyptien des studios Atlas devant les montagnes',
    author: 'Yair Haklai',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Atlas_Corporation_Studios-Ouarzazate.jpg',
  },
  {
    // Oujda : Bab Sidi Abdelouahab
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Oujda.baba_sidi_abdel_wahab.jpg/1280px-Oujda.baba_sidi_abdel_wahab.jpg',
    description: 'La porte Bab Sidi Abdelouahab',
    author: 'Iznassen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oujda.baba_sidi_abdel_wahab.jpg',
  },
  {
    // Oujda : Médina d'Oujda
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Oujda.3skaki.jpg/1280px-Oujda.3skaki.jpg',
    description: "Une fontaine en zellige de la médina d'Oujda",
    author: 'Iznassen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oujda.3skaki.jpg',
  },
  {
    // Rabat : Chellah
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Roman_Ruins_Zawiya_Chellah_Rabat_Nov25_A7CR_08989.jpg/1280px-Roman_Ruins_Zawiya_Chellah_Rabat_Nov25_A7CR_08989.jpg',
    description: 'Les ruines de la nécropole du Chellah',
    author: 'Timothy A. Gonsalves',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Roman_Ruins_Zawiya_Chellah_Rabat_Nov25_A7CR_08989.jpg',
  },
  {
    // Rabat : Jardin d'essais botaniques
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Jardin_d%27essais_de_Rabat%2C_Morocco_in_September_2026_11.jpg/1280px-Jardin_d%27essais_de_Rabat%2C_Morocco_in_September_2026_11.jpg',
    description: "Des parterres fleuris du jardin d'essais botaniques",
    author: '14GTR',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Jardin_d%27essais_de_Rabat,_Morocco_in_September_2026_11.jpg',
  },
  {
    // Rabat : Kasbah des Oudayas
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Kasbah_Oudayas_exterior.jpg/1280px-Kasbah_Oudayas_exterior.jpg',
    description: 'La porte monumentale de la kasbah des Oudayas',
    author: 'Davide Cesare Veniani',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kasbah_Oudayas_exterior.jpg',
  },
  {
    // Rabat : Mausolée Mohammed V
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Morocco_-_Mausoleum_of_Mohammed_V.jpg/1280px-Morocco_-_Mausoleum_of_Mohammed_V.jpg',
    description: 'Le mausolée Mohammed V',
    author: 'P. Hughes',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Morocco_-_Mausoleum_of_Mohammed_V.jpg',
  },
  {
    // Rabat : Musée Mohammed VI d'art moderne et contemporain
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/MMVI.JPG/1280px-MMVI.JPG',
    description: "La façade du musée Mohammed VI d'art moderne et contemporain",
    author: "J. N'Demenye",
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:MMVI.JPG',
  },
  {
    // Rabat : Tour Hassan
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/%22Unvollendet_geblieben_sind_Turm_und_Moschee%22._05.jpg/1280px-%22Unvollendet_geblieben_sind_Turm_und_Moschee%22._05.jpg',
    description: "La tour Hassan au bout de l'esplanade de colonnes",
    author: 'Holger Uwe Schmitt',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:%22Unvollendet_geblieben_sind_Turm_und_Moschee%22._05.jpg',
  },
  {
    // Salé : Grande mosquée de Salé
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Inside_the_great_mosque_of_Sal%C3%A9.jpg/1280px-Inside_the_great_mosque_of_Sal%C3%A9.jpg',
    description: 'La cour intérieure de la grande mosquée de Salé',
    author: 'Anass Sedrati',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Inside_the_great_mosque_of_Sal%C3%A9.jpg',
  },
  {
    // Salé : Médersa mérinide de Salé
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/Sal%C3%A9_Madrasa_DSCF6650.jpg/1280px-Sal%C3%A9_Madrasa_DSCF6650.jpg',
    description: 'La cour sculptée de la médersa mérinide de Salé',
    author: 'R Prazeres',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sal%C3%A9_Madrasa_DSCF6650.jpg',
  },
  {
    // Salé : Médina de Salé
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/Sal%C3%A9_Medina_-_Bab_Lamrissa_%28side_view%29.jpg/1280px-Sal%C3%A9_Medina_-_Bab_Lamrissa_%28side_view%29.jpg',
    description: 'La porte Bab Lamrissa dans les remparts de la médina de Salé',
    author: 'Aemazy',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Sal%C3%A9_Medina_-_Bab_Lamrissa_(side_view).jpg',
  },
  {
    // Tanger : Café Hafa
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/%D9%85%D9%82%D9%87%D9%89_%D8%A7%D9%84%D8%AD%D8%A7%D9%81%D8%A9_%D8%B7%D9%86%D8%AC%D8%A9.jpg/1280px-%D9%85%D9%82%D9%87%D9%89_%D8%A7%D9%84%D8%AD%D8%A7%D9%81%D8%A9_%D8%B7%D9%86%D8%AC%D8%A9.jpg',
    description: "L'enseigne du café Hafa, fondé en 1921",
    author: 'RACHID BAYA',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:%D9%85%D9%82%D9%87%D9%89_%D8%A7%D9%84%D8%AD%D8%A7%D9%81%D8%A9_%D8%B7%D9%86%D8%AC%D8%A9.jpg',
  },
  {
    // Tanger : Cap Spartel
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Cap_Spartel_Morocco_-_panoramio_%281%29.jpg/1280px-Cap_Spartel_Morocco_-_panoramio_%281%29.jpg',
    description: 'Le phare du cap Spartel au-dessus de la mer',
    author: 'Hiroki Ogawa',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Cap_Spartel_Morocco_-_panoramio_(1).jpg',
  },
  {
    // Tanger : Grottes d'Hercule
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Cuevas_de_H%C3%A9rcules%2C_Cabo_Espartel%2C_Marruecos%2C_2015-12-11%2C_DD_22-24_HDR.JPG/1280px-Cuevas_de_H%C3%A9rcules%2C_Cabo_Espartel%2C_Marruecos%2C_2015-12-11%2C_DD_22-24_HDR.JPG',
    description: "L'intérieur des grottes d'Hercule",
    author: 'Diego Delso',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Cuevas_de_H%C3%A9rcules,_Cabo_Espartel,_Marruecos,_2015-12-11,_DD_22-24_HDR.JPG',
  },
  {
    // Tanger : Légation américaine de Tanger
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/American_Legation_Tangier_3.jpg/1280px-American_Legation_Tangier_3.jpg',
    description: 'Le patio de la légation américaine de Tanger',
    author: 'Susan',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:American_Legation_Tangier_3.jpg',
  },
  {
    // Tanger : Musée de la Kasbah
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Kasbah_Museum_of_Tangier_17092021_002.jpg/1280px-Kasbah_Museum_of_Tangier_17092021_002.jpg',
    description: 'Les arcades et les mosaïques du musée de la Kasbah',
    author: 'Yamen',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kasbah_Museum_of_Tangier_17092021_002.jpg',
  },
  {
    // Tétouan : Médina de Tétouan
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Tetouan_Old_Medina_streets_4.jpg/1280px-Tetouan_Old_Medina_streets_4.jpg',
    description: 'Une ruelle couverte de la médina de Tétouan',
    author: 'Ideophagous',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tetouan_Old_Medina_streets_4.jpg',
  },
  {
    // Tétouan : Musée archéologique de Tétouan
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Mus%C3%A9e_de_T%C3%A9touan_MedinaStories_09112020_007.jpg/1280px-Mus%C3%A9e_de_T%C3%A9touan_MedinaStories_09112020_007.jpg',
    description: 'Les vitrines du musée archéologique de Tétouan',
    author: 'Yamen',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Mus%C3%A9e_de_T%C3%A9touan_MedinaStories_09112020_007.jpg',
  },
  {
    // Tétouan : Musée Bab el Oqla
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Ethnographic_museum_%D8%A7%D9%84%D9%85%D8%AA%D8%AD%D9%81_%D8%A7%D9%84%D8%A5%D8%AB%D9%86%D9%88%D8%BA%D8%B1%D8%A7%D9%81%D9%8A.jpg/1280px-Ethnographic_museum_%D8%A7%D9%84%D9%85%D8%AA%D8%AD%D9%81_%D8%A7%D9%84%D8%A5%D8%AB%D9%86%D9%88%D8%BA%D8%B1%D8%A7%D9%81%D9%8A.jpg',
    description: 'La porte du musée Bab el Oqla',
    author: 'Oumaima Achoua',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Ethnographic_museum_%D8%A7%D9%84%D9%85%D8%AA%D8%AD%D9%81_%D8%A7%D9%84%D8%A5%D8%AB%D9%86%D9%88%D8%BA%D8%B1%D8%A7%D9%81%D9%8A.jpg',
  },
  {
    // Fès : Café Clock (Flickr)
    imageUrl: 'https://live.staticflickr.com/3333/3636644750_10f4918f8e_b.jpg',
    description: "Le patio du Café Clock vu depuis l'étage",
    author: 'nathalie_r',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/35192798@N00/3636644750',
  },
  {
    // Casablanca : La Sqala (Flickr)
    imageUrl: 'https://live.staticflickr.com/4031/4321926631_2c85aaabb6_b.jpg',
    description: 'La porte bleue du bastion ouvrant sur le jardin de La Sqala',
    author: 'agharass',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/agharass/4321926631',
  },
  {
    // Marrakech : Dar Yacout (Flickr)
    imageUrl: 'https://live.staticflickr.com/8053/8138977063_883e7aa171_b.jpg',
    description: 'Une table de salades marocaines dans le patio de Dar Yacout',
    author: 'David Berkowitz',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/25897810@N00/8138977063',
  },
  {
    // Chefchaouen : Bab Ssour (Flickr)
    // NOTE INTERNE : licence CC BY-NC 2.0, usage NON COMMERCIAL uniquement. Retenue parce que MoroccoTravelAI est un
    // projet exclusivement académique et non commercial (confirmé le 2026-12-25). À retirer ou à faire autoriser par
    // l'auteur avant tout usage commercial.
    imageUrl: 'https://live.staticflickr.com/4858/32313945388_c46fa892c9_b.jpg',
    description: "La façade bleue et l'enseigne du restaurant Bab Ssour",
    author: 'Leng Cheng',
    license: 'CC BY-NC 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/48570982@N08/32313945388',
  },
  {
    // Marrakech : Balade en quad dans le désert d’Agafay (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Agafay_Desert%2C_Morocco%2C_20250125_1752_7275.jpg/1280px-Agafay_Desert%2C_Morocco%2C_20250125_1752_7275.jpg',
    description: "Photo d'illustration : les pistes du désert d'Agafay, avec le Haut Atlas au loin",
    author: 'Jakub Hałun',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Agafay_Desert,_Morocco,_20250125_1752_7275.jpg',
    representative: true,
  },
  {
    // Casablanca : Église du Sacré-Cœur (Flickr)
    // NOTE INTERNE : licence CC BY-NC 4.0, usage NON COMMERCIAL uniquement. Retenue parce que MoroccoTravelAI est un
    // projet exclusivement académique et non commercial (confirmé le 2026-12-25). À retirer ou à faire autoriser par
    // l'auteur avant tout usage commercial.
    imageUrl: 'https://live.staticflickr.com/65535/55029421976_8f254dfccf_b.jpg',
    description: 'La façade blanche Art déco de la cathédrale du Sacré-Cœur de Casablanca',
    author: 'Anita363',
    license: 'CC BY-NC 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    sourceUrl: 'https://www.flickr.com/photos/anitagould/55029421976',
  },
  {
    // Oujda : Grande mosquée d'Oujda (Commons)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Oujda.jamaa_kbir.JPG/1280px-Oujda.jamaa_kbir.JPG',
    description: "Le minaret et la fontaine en zellige de la Grande Mosquée d'Oujda",
    author: 'Iznassen',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oujda.jamaa_kbir.JPG',
  },
  {
    // Ifrane : Parc national d'Ifrane (Commons)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/108_For%C3%AAt_d%27Ifrane_apr%C3%A8s_les_pr%C3%A9cipitations_de_2010.JPG/1280px-108_For%C3%AAt_d%27Ifrane_apr%C3%A8s_les_pr%C3%A9cipitations_de_2010.JPG',
    description: "La forêt de cèdres du parc national d'Ifrane au bord d'un lac",
    author: 'Ghottes',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:108_For%C3%AAt_d%27Ifrane_apr%C3%A8s_les_pr%C3%A9cipitations_de_2010.JPG',
  },
  {
    // Essaouira : Taros (Commons)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Essaouira_-_panoramio_%2811%29.jpg/1280px-Essaouira_-_panoramio_%2811%29.jpg',
    description: "La façade blanche et l'enseigne du Taros, avec ses parasols sur le toit-terrasse",
    author: "Patrick Nouhailler's…",
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Essaouira_-_panoramio_(11).jpg',
  },
  {
    // Rabat : Dar Naji (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Moroccan_meat_tagine_with_red_olives_and_preserved_lemon_in_earthenware.jpg/1280px-Moroccan_meat_tagine_with_red_olives_and_preserved_lemon_in_earthenware.jpg',
    description: "Photo d'illustration : un tajine de viande aux olives et citron confit",
    author: 'الحمازي',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Moroccan_meat_tagine_with_red_olives_and_preserved_lemon_in_earthenware.jpg',
    representative: true,
  },
  {
    // Rabat : Le Dhow (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/BouregregRabat.jpg/1280px-BouregregRabat.jpg',
    description: "Photo d'illustration : l'embouchure du Bouregreg au pied des remparts des Oudayas, à Rabat",
    author: 'Elgaard',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:BouregregRabat.jpg',
    representative: true,
  },
  {
    // Tanger : El Morocco Club (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Bab_Kasbah_Place_du_Tabor_Tangier_Marokko.jpg/1280px-Bab_Kasbah_Place_du_Tabor_Tangier_Marokko.jpg',
    description: "Photo d'illustration : Bab Kasbah, sur la place du Tabor, dans la kasbah de Tanger",
    author: 'Herbert wie',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bab_Kasbah_Place_du_Tabor_Tangier_Marokko.jpg',
    representative: true,
  },
  {
    // Fès : The Ruined Garden (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Restaurant_Garden_Akbat_Sbaa_Douh_Fes_Marokko.jpg/1280px-Restaurant_Garden_Akbat_Sbaa_Douh_Fes_Marokko.jpg',
    description: "Photo d'illustration : le jardin d'un restaurant de la médina de Fès",
    author: 'Herbert wie',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Restaurant_Garden_Akbat_Sbaa_Douh_Fes_Marokko.jpg',
    representative: true,
  },
  {
    // Marrakech : Nomad (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Rahba_Kedima_in_Marrakech%2C_20250125_1333_7257.jpg/1280px-Rahba_Kedima_in_Marrakech%2C_20250125_1333_7257.jpg',
    description: "Photo d'illustration : les vanneries de la place Rahba Kedima, que surplombe le restaurant",
    author: 'Jakub Hałun',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Rahba_Kedima_in_Marrakech,_20250125_1333_7257.jpg',
    representative: true,
  },
  {
    // Marrakech : Le Jardin de Marrakech (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Mint_tea%2C_Marrakesh.jpg/1280px-Mint_tea%2C_Marrakesh.jpg',
    description: "Photo d'illustration : un verre de thé à la menthe servi à Marrakech",
    author: 'Adam Harangozó',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mint_tea,_Marrakesh.jpg',
    representative: true,
  },
  {
    // Marrakech : Restaurant Test Marrakech (Commons, photo d’illustration)
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Taj%C3%ADn%2C_recipiente_de_la_cocina_tradicional_en_Marruecos.jpg/1280px-Taj%C3%ADn%2C_recipiente_de_la_cocina_tradicional_en_Marruecos.jpg',
    description: "Photo d'illustration : des plats à tajine en terre cuite",
    author: 'Juan Emilio Prades Bel',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Taj%C3%ADn,_recipiente_de_la_cocina_tradicional_en_Marruecos.jpg',
    representative: true,
  },
];
