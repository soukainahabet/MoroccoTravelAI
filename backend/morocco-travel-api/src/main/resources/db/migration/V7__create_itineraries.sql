-- =====================================================================
-- V7 : itinéraires personnels et leurs étapes ordonnées.
-- Une étape vise une destination OU un service touristique (règle applicative).
-- L'ordre (position 0..n-1, contigu) est maintenu par l'application ; pas de contrainte
-- UNIQUE sur la position pour permettre le réordonnancement en une transaction.
-- =====================================================================

CREATE TABLE `itineraries` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(2000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_itinerary_user` (`user_id`,`created_at`),
  CONSTRAINT `fk_itinerary_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_itinerary_dates` CHECK (`start_date` IS NULL OR `end_date` IS NULL OR `end_date` >= `start_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `itinerary_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `itinerary_id` bigint NOT NULL,
  `position` int NOT NULL,
  `destination_id` bigint DEFAULT NULL,
  `listing_id` bigint DEFAULT NULL,
  `visit_date` date DEFAULT NULL,
  `duration_minutes` int DEFAULT NULL,
  `notes` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_itinerary_item_order` (`itinerary_id`,`position`),
  KEY `idx_itinerary_item_destination` (`destination_id`),
  KEY `idx_itinerary_item_listing` (`listing_id`),
  CONSTRAINT `fk_itinerary_item_itinerary` FOREIGN KEY (`itinerary_id`) REFERENCES `itineraries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_itinerary_item_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_itinerary_item_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_itinerary_item_position` CHECK (`position` >= 0),
  CONSTRAINT `chk_itinerary_item_duration` CHECK (`duration_minutes` IS NULL OR `duration_minutes` BETWEEN 1 AND 1440)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
