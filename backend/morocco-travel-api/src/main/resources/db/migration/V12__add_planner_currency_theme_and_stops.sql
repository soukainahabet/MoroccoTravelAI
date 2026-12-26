-- =====================================================================
-- V12 : planificateur F3 (migration additive, non destructive, sans reprise de données).
--
-- 1. Itinéraire : devise d'affichage, standing, thème, et instantané du taux de change.
--    Toutes les colonnes sont NULL par défaut : un itinéraire existant garde exactement son état
--    (devise NULL = MAD, standing et thème non précisés). Le budget reste stocké en MAD dans `budget` ;
--    `exchange_rate` (1 MAD = exchange_rate devise), sa date et sa source seront renseignés par le service
--    de conversion (phase ultérieure).
-- 2. Étapes facultatives : destinations secondaires du séjour, ordonnées (positions 0..n-1 maintenues par
--    l'application). Contrairement à `itinerary_items` (V7), la position est UNIQUE par itinéraire :
--    l'application remplace la liste par suppression puis insertion, jamais par permutation en place.
-- Aucune donnée existante n'est modifiée ; aucune colonne n'est supprimée ni renommée.
-- =====================================================================

-- 1. Itinéraire.
ALTER TABLE `itineraries`
  ADD COLUMN `currency` enum('MAD','EUR','USD','GBP','SAR','AED') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `budget`,
  ADD COLUMN `standing` enum('STANDARD','LUXURY_RIAD') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `currency`,
  ADD COLUMN `theme` enum('COMPLETE_EXPERIENCE','HISTORY_HERITAGE','CULINARY_SAFARI','CULTURE_CRAFT','NATURE_HIKING','SAHARA_DESERT','LUXURY_SPA') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `standing`,
  ADD COLUMN `exchange_rate` decimal(18,8) DEFAULT NULL AFTER `theme`,
  ADD COLUMN `exchange_rate_date` date DEFAULT NULL AFTER `exchange_rate`,
  ADD COLUMN `exchange_rate_source` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `exchange_rate_date`,
  ADD CONSTRAINT `chk_itinerary_exchange_rate` CHECK (`exchange_rate` IS NULL OR `exchange_rate` > 0);

-- 2. Étapes facultatives.
CREATE TABLE `itinerary_stops` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `itinerary_id` bigint NOT NULL,
  `destination_id` bigint NOT NULL,
  `position` int NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_itinerary_stop_position` (`itinerary_id`,`position`),
  UNIQUE KEY `uk_itinerary_stop_destination` (`itinerary_id`,`destination_id`),
  KEY `idx_itinerary_stop_destination` (`destination_id`),
  CONSTRAINT `fk_itinerary_stop_itinerary` FOREIGN KEY (`itinerary_id`) REFERENCES `itineraries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_itinerary_stop_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_itinerary_stop_position` CHECK (`position` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
