-- =====================================================================
-- V8 : demandes de réservation (sans paiement) d'un hébergement ou d'une activité.
-- Statuts : PENDING -> CONFIRMED / REJECTED (administrateur) ; PENDING / CONFIRMED -> CANCELLED (client).
-- Hébergement : start_date = arrivée, end_date = départ (exclu, > start_date).
-- Activité : une seule date (end_date NULL).
-- Historique conservé : un utilisateur ou un service ayant des réservations ne peut pas
-- être supprimé (RESTRICT) ; l'API propose de désactiver le service.
-- =====================================================================

CREATE TABLE `reservations` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `listing_id` bigint NOT NULL,
  `status` enum('PENDING','CONFIRMED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `guests` int NOT NULL,
  `message` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `admin_note` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decided_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_reservation_user` (`user_id`,`created_at`),
  KEY `idx_reservation_listing_status` (`listing_id`,`status`),
  KEY `idx_reservation_status` (`status`,`created_at`),
  CONSTRAINT `fk_reservation_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_reservation_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`),
  CONSTRAINT `chk_reservation_guests` CHECK (`guests` BETWEEN 1 AND 20),
  CONSTRAINT `chk_reservation_dates` CHECK (`end_date` IS NULL OR `end_date` > `start_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
