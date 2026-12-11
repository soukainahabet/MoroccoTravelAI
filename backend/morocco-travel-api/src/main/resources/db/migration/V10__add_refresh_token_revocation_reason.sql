-- V10 : cause de révocation des refresh tokens (migration additive).
--
-- Avant V10, seule la date de révocation était connue : un token révoqué par un logout ou un changement de
-- mot de passe était traité comme un vol s'il était présenté de nouveau (révocation de toutes les sessions).
-- Désormais, seule la réutilisation d'un token consommé par ROTATION est suspecte.
--
-- 1. Deux colonnes facultatives : la cause et la date de première détection de réutilisation.
ALTER TABLE `refresh_tokens`
  ADD COLUMN `revocation_reason`
    enum('ROTATION','LOGOUT','PASSWORD_CHANGE','ROLE_CHANGE','ACCOUNT_DISABLED','REUSE_DETECTED','LEGACY_UNKNOWN')
    COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `revoked_at`,
  ADD COLUMN `reuse_detected_at` datetime(6) DEFAULT NULL AFTER `revocation_reason`;

-- 2. Révocations antérieures : cause inconnue (aucune ligne supprimée, seule la nouvelle colonne est renseignée).
UPDATE `refresh_tokens`
SET `revocation_reason` = 'LEGACY_UNKNOWN'
WHERE `revoked_at` IS NOT NULL
  AND `revocation_reason` IS NULL;

-- 3. Cohérence : une cause si et seulement si le token est révoqué ; détection de réutilisation sur ROTATION seulement.
ALTER TABLE `refresh_tokens`
  ADD CONSTRAINT `chk_refresh_token_reason` CHECK ((`revoked_at` IS NULL) = (`revocation_reason` IS NULL)),
  ADD CONSTRAINT `chk_refresh_token_reuse` CHECK (`reuse_detected_at` IS NULL OR `revocation_reason` = 'ROTATION');
