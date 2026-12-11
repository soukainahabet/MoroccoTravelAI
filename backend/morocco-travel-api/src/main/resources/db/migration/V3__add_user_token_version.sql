-- =====================================================================
-- V3 : version des jetons d'un utilisateur.
-- Inscrite dans chaque access token (claim "ver") et comparée à chaque requête : l'incrémenter
-- (changement de mot de passe ou de rôles, désactivation, vol de refresh token détecté)
-- invalide immédiatement tous les access tokens déjà émis. Ajout de colonne uniquement.
-- =====================================================================

ALTER TABLE `users` ADD COLUMN `token_version` int NOT NULL DEFAULT 0;
