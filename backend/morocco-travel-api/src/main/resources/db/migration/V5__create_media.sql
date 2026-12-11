-- =====================================================================
-- V5 : médias (images, vidéos) d'une destination OU d'un service touristique.
-- Uniquement des URL et des métadonnées : aucun fichier binaire en base.
-- Exactement une cible (destination_id ou listing_id) : règle vérifiée par l'application
-- (MySQL interdit un CHECK sur une colonne portant une clé étrangère ON DELETE CASCADE).
-- =====================================================================

CREATE TABLE `media` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `destination_id` bigint DEFAULT NULL,
  `listing_id` bigint DEFAULT NULL,
  `media_type` enum('IMAGE','VIDEO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `caption` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `position` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_media_destination` (`destination_id`,`position`),
  KEY `idx_media_listing` (`listing_id`,`position`),
  CONSTRAINT `fk_media_destination` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_media_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_media_position` CHECK (`position` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
