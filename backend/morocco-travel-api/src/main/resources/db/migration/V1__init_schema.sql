-- =====================================================================
-- V1 : schéma initial de MoroccoTravelAI (module Destination).
--
-- Reproduit à l'identique la table `destinations` créée auparavant par Hibernate
-- (ddl-auto=update), d'après le dump mysqldump du 2026-12-09 : colonnes, types,
-- ENUM, clé primaire, contrainte d'unicité et index.
--
-- Sur la base de développement existante, cette migration N'EST PAS exécutée :
-- Flyway la marque comme appliquée (baseline, profil dev uniquement).
-- Elle s'exécute uniquement sur une base vide (tests, nouvelle installation, production).
--
-- Ajouter une valeur à DestinationCategory exige une nouvelle migration (ALTER ... ENUM).
-- =====================================================================

CREATE TABLE `destinations` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `category` enum('BEACH','CITY','CULTURAL','DESERT','HISTORICAL_SITE','MEDINA','MOUNTAIN','NATURE','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `city` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` double DEFAULT NULL,
  `longitude` double DEFAULT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `region` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_destination_name_city` (`name`,`city`),
  KEY `idx_destination_city` (`city`),
  KEY `idx_destination_region` (`region`),
  KEY `idx_destination_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
