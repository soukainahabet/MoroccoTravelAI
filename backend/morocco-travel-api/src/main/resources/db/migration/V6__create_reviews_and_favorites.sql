-- =====================================================================
-- V6 : avis (note 1 à 5 + commentaire) et favoris des utilisateurs.
-- Cible : une destination OU un service touristique (exactement une, règle applicative).
-- Un seul avis et un seul favori par utilisateur et par cible (contraintes UNIQUE ;
-- plusieurs NULL restent permis, ce qui autorise les deux types de cible).
-- Les notes moyennes sont calculées à la demande (pas de donnée dupliquée).
-- =====================================================================

CREATE TABLE `reviews` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `destination_id` bigint DEFAULT NULL,
  `listing_id` bigint DEFAULT NULL,
  `rating` int NOT NULL,
  `comment` varchar(2000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('VISIBLE','HIDDEN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_review_user_destination` (`user_id`,`destination_id`),
  UNIQUE KEY `uk_review_user_listing` (`user_id`,`listing_id`),
  KEY `idx_review_destination_status` (`destination_id`,`status`),
  KEY `idx_review_listing_status` (`listing_id`,`status`),
  KEY `idx_review_status` (`status`),
  CONSTRAINT `fk_review_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_review_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_review_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_review_rating` CHECK (`rating` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `favorites` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `destination_id` bigint DEFAULT NULL,
  `listing_id` bigint DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_favorite_user_destination` (`user_id`,`destination_id`),
  UNIQUE KEY `uk_favorite_user_listing` (`user_id`,`listing_id`),
  KEY `idx_favorite_destination` (`destination_id`),
  KEY `idx_favorite_listing` (`listing_id`),
  CONSTRAINT `fk_favorite_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_favorite_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_favorite_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
