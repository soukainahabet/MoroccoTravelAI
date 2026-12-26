-- =====================================================================
-- V13 : sentiment des avis déterminé par l'IA (migration additive, non destructive, sans reprise de données).
--
-- Colonnes NULL par défaut : un avis existant reste « non analysé » (sentiment NULL) jusqu'à l'analyse
-- automatique (après chaque création ou modification du commentaire) ou au rattrapage par un administrateur.
-- Un avis sans commentaire n'est jamais analysé. Aucune donnée existante n'est modifiée.
-- =====================================================================

ALTER TABLE `reviews`
  ADD COLUMN `sentiment` enum('POSITIVE','NEUTRAL','NEGATIVE') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `status`,
  ADD COLUMN `sentiment_model` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `sentiment`,
  ADD COLUMN `sentiment_analyzed_at` datetime(6) DEFAULT NULL AFTER `sentiment_model`,
  ADD KEY `idx_review_sentiment` (`sentiment`);
