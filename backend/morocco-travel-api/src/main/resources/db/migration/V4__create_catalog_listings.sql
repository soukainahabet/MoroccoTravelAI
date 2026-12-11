-- =====================================================================
-- V4 : catalogue touristique rattaché aux destinations (héritage JOINED).
--
-- `listings` porte les champs communs à tous les services touristiques ;
-- chaque type a sa table de détails, dont la clé primaire est aussi la clé
-- étrangère vers `listings` (suppression en cascade du détail avec le service).
-- Ville et région ne sont PAS dupliquées : elles proviennent de la destination.
-- Prix indicatifs en dirhams (MAD), DECIMAL(10,2).
-- Un service ne peut pas être supprimé avec sa destination (RESTRICT) : l'API
-- refuse la suppression d'une destination qui a encore des services.
-- Ajouts uniquement : aucune table existante n'est modifiée.
-- =====================================================================

CREATE TABLE `listings` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `destination_id` bigint NOT NULL,
  `type` enum('ACCOMMODATION','RESTAURANT','ACTIVITY','EVENT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` double DEFAULT NULL,
  `longitude` double DEFAULT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('ACTIVE','INACTIVE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_listing_destination_type_name` (`destination_id`,`type`,`name`),
  KEY `idx_listing_type_status` (`type`,`status`),
  KEY `idx_listing_status` (`status`),
  CONSTRAINT `fk_listing_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `accommodations` (
  `id` bigint NOT NULL,
  `accommodation_type` enum('HOTEL','RIAD','GUEST_HOUSE','HOSTEL','DESERT_CAMP','APARTMENT','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `star_rating` int DEFAULT NULL,
  `price_per_night` decimal(10,2) DEFAULT NULL,
  `check_in_time` time DEFAULT NULL,
  `check_out_time` time DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_accommodation_type` (`accommodation_type`),
  CONSTRAINT `fk_accommodation_listing` FOREIGN KEY (`id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_accommodation_stars` CHECK (`star_rating` IS NULL OR `star_rating` BETWEEN 1 AND 5),
  CONSTRAINT `chk_accommodation_price` CHECK (`price_per_night` IS NULL OR `price_per_night` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `restaurants` (
  `id` bigint NOT NULL,
  `cuisine` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `price_range` enum('BUDGET','MODERATE','EXPENSIVE','LUXURY') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `average_price` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_restaurant_listing` FOREIGN KEY (`id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_restaurant_price` CHECK (`average_price` IS NULL OR `average_price` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Horaires d'ouverture : plusieurs plages par jour possibles (ex. midi et soir).
-- closes_at < opens_at signifie une fermeture après minuit (le lendemain).
CREATE TABLE `restaurant_opening_hours` (
  `restaurant_id` bigint NOT NULL,
  `day_of_week` enum('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY') COLLATE utf8mb4_unicode_ci NOT NULL,
  `opens_at` time NOT NULL,
  `closes_at` time NOT NULL,
  PRIMARY KEY (`restaurant_id`,`day_of_week`,`opens_at`),
  CONSTRAINT `fk_opening_hours_restaurant` FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_opening_hours_range` CHECK (`opens_at` <> `closes_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Activités et attractions (excursions, visites, monuments, musées...) : une seule table.
CREATE TABLE `activities` (
  `id` bigint NOT NULL,
  `activity_category` enum('EXCURSION','GUIDED_TOUR','ADVENTURE','CULTURAL_SITE','MONUMENT','MUSEUM','NATURE','WELLNESS','WORKSHOP','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration_minutes` int DEFAULT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_activity_category` (`activity_category`),
  CONSTRAINT `fk_activity_listing` FOREIGN KEY (`id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_activity_duration` CHECK (`duration_minutes` IS NULL OR `duration_minutes` BETWEEN 1 AND 10080),
  CONSTRAINT `chk_activity_price` CHECK (`price` IS NULL OR `price` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `events` (
  `id` bigint NOT NULL,
  `event_category` enum('FESTIVAL','MOUSSEM','CONCERT','EXHIBITION','SPORT','FAIR','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `start_time` time DEFAULT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_event_dates` (`start_date`,`end_date`),
  KEY `idx_event_category` (`event_category`),
  CONSTRAINT `fk_event_listing` FOREIGN KEY (`id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_event_dates` CHECK (`end_date` >= `start_date`),
  CONSTRAINT `chk_event_price` CHECK (`price` IS NULL OR `price` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
