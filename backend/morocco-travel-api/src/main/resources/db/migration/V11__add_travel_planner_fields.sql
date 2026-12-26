-- =====================================================================
-- V11 : champs du planificateur de voyage (migration additive, non destructive).
--
-- Jusqu'ici, le frontend rangeait ces données dans du texte libre, dans un bloc versionné :
--   - itinéraire : en fin de `description`, `[mt-planner]{"v":1,"p":"COUPLE","n":2,"b":3000,"d":4,"pr":["NATURE"]}`
--     (p = profil, n = voyageurs, b = budget en MAD, d = destination principale, pr = préférences) ;
--   - étape : en tête de `notes`, `[mt]{"k":"restaurant","t":"12:30","m":"LUNCH"}` suivi d'un saut de ligne
--     (k = nature de l'élément, t = heure de début, m = repas).
-- V11 crée de vraies colonnes typées puis y recopie ces valeurs (section 4). Les textes `description` et `notes`
-- ne sont PAS modifiés : aucune donnée n'est supprimée ; le frontend retire le bloc lors du prochain
-- enregistrement par l'utilisateur. Les valeurs invalides ou incohérentes sont ignorées (colonne laissée NULL).
-- La reprise est idempotente : elle ne remplit que des colonnes encore NULL.
-- =====================================================================

-- 1. Itinéraire : profil, voyageurs, budget, destination principale.
ALTER TABLE `itineraries`
  ADD COLUMN `traveler_profile` enum('SOLO','COUPLE','FAMILY','FRIENDS') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `end_date`,
  ADD COLUMN `traveler_count` int DEFAULT NULL AFTER `traveler_profile`,
  ADD COLUMN `budget` decimal(12,2) DEFAULT NULL AFTER `traveler_count`,
  ADD COLUMN `main_destination_id` bigint DEFAULT NULL AFTER `budget`,
  ADD KEY `idx_itinerary_main_destination` (`main_destination_id`),
  ADD CONSTRAINT `fk_itinerary_main_destination` FOREIGN KEY (`main_destination_id`) REFERENCES `destinations` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `chk_itinerary_traveler_count` CHECK (`traveler_count` IS NULL OR `traveler_count` BETWEEN 1 AND 20),
  ADD CONSTRAINT `chk_itinerary_budget` CHECK (`budget` IS NULL OR `budget` >= 0);

-- 2. Préférences touristiques : catégories d'activités du catalogue (mêmes valeurs que activities.activity_category).
CREATE TABLE `itinerary_preferences` (
  `itinerary_id` bigint NOT NULL,
  `preference` enum('EXCURSION','GUIDED_TOUR','ADVENTURE','CULTURAL_SITE','MONUMENT','MUSEUM','NATURE','WELLNESS','WORKSHOP','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`itinerary_id`,`preference`),
  CONSTRAINT `fk_itinerary_preference_itinerary` FOREIGN KEY (`itinerary_id`) REFERENCES `itineraries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Étape : heure de début et repas (repas réservé aux restaurants, règle applicative).
ALTER TABLE `itinerary_items`
  ADD COLUMN `start_time` time DEFAULT NULL AFTER `visit_date`,
  ADD COLUMN `meal_type` enum('BREAKFAST','LUNCH','DINNER') COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `duration_minutes`;

-- 4. Reprise des métadonnées provisoires.
--    Règle de sûreté : aucune fonction JSON ne lit directement un texte. Chacune reçoit le bloc « gardé »
--      IF(JSON_VALID(bloc), bloc, NULL)
--    c'est-à-dire un JSON valide ou NULL (les fonctions JSON renvoient alors NULL, sans erreur). La garde est
--    dans l'argument lui-même : elle ne dépend ni de l'ordre d'évaluation des conditions WHERE, AND ou CASE,
--    ni du plan choisi par MySQL. Toutes les colonnes sont qualifiées par l'alias de leur table : dans une
--    sous-requête, une colonne non qualifiée serait résolue sur la table de la sous-requête
--    (destinations.description, listings.description...), pas sur la ligne en cours de reprise.

-- 4a. Itinéraires : bloc `[mt-planner]` (le dernier de la description), version 1.
--     Une colonne déjà renseignée n'est jamais remplacée (COALESCE).
UPDATE `itineraries` i
SET
  i.`traveler_profile` = COALESCE(i.`traveler_profile`, CASE
    WHEN JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.p')) IN ('SOLO','COUPLE','FAMILY','FRIENDS')
      THEN JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.p'))
  END),
  i.`traveler_count` = COALESCE(i.`traveler_count`, CASE
    WHEN JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.n')) = 'INTEGER'
     AND JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.n') BETWEEN 1 AND 20
      THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.n')) AS SIGNED)
  END),
  i.`budget` = COALESCE(i.`budget`, CASE
    WHEN JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.b')) IN ('INTEGER','DOUBLE','DECIMAL')
     AND JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.b') BETWEEN 0 AND 9999999999.99
      THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.b')) AS DECIMAL(12,2))
  END),
  i.`main_destination_id` = COALESCE(i.`main_destination_id`, CASE
    WHEN JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.d')) = 'INTEGER'
     AND EXISTS (SELECT 1 FROM `destinations` d
                 WHERE d.`id` = JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.d'))
      THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.d')) AS SIGNED)
  END)
WHERE i.`description` LIKE '%[mt-planner]{%'
  AND i.`traveler_profile` IS NULL
  AND JSON_TYPE(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL)) = 'OBJECT'
  AND JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.v') = 1;

-- 4b. Préférences du même bloc (valeurs inconnues ignorées, doublons ignorés).
INSERT INTO `itinerary_preferences` (`itinerary_id`, `preference`)
SELECT DISTINCT i.`id`, jt.`preference`
FROM `itineraries` i,
     JSON_TABLE(
       CASE
         WHEN i.`description` LIKE '%[mt-planner]{%'
          AND JSON_TYPE(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL)) = 'OBJECT'
          AND JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.v') = 1
          AND JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.pr')) = 'ARRAY'
           THEN JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1)), SUBSTRING_INDEX(i.`description`, '[mt-planner]', -1), NULL), '$.pr')
         ELSE JSON_ARRAY()
       END,
       '$[*]' COLUMNS (`preference` varchar(30) PATH '$')
     ) AS jt
WHERE jt.`preference` IN ('EXCURSION','GUIDED_TOUR','ADVENTURE','CULTURAL_SITE','MONUMENT','MUSEUM','NATURE','WELLNESS','WORKSHOP')
  AND NOT EXISTS (SELECT 1 FROM `itinerary_preferences` p
                  WHERE p.`itinerary_id` = i.`id` AND p.`preference` = jt.`preference` COLLATE utf8mb4_unicode_ci);

-- 4c. Étapes : bloc `[mt]{...}` en tête des notes, jusqu'au premier saut de ligne.
--     Heure au format HH:mm ; repas seulement pour une étape qui vise un restaurant.
--     Seules les étapes dont l'heure et le repas sont encore vides sont reprises (rien n'est remplacé).
UPDATE `itinerary_items` it
SET
  it.`start_time` = CASE
    WHEN JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL), '$.t')) = 'STRING'
     AND REGEXP_LIKE(JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL), '$.t')), '^([01][0-9]|2[0-3]):[0-5][0-9]$')
      THEN CAST(CONCAT(JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL), '$.t')), ':00') AS TIME)
  END,
  it.`meal_type` = CASE
    WHEN JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL), '$.m')) IN ('BREAKFAST','LUNCH','DINNER')
     AND it.`listing_id` IN (SELECT l.`id` FROM `listings` l WHERE l.`type` = 'RESTAURANT')
      THEN JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL), '$.m'))
  END
WHERE it.`notes` LIKE '[mt]{%'
  AND it.`start_time` IS NULL
  AND it.`meal_type` IS NULL
  AND JSON_TYPE(IF(JSON_VALID(SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1)), SUBSTRING_INDEX(SUBSTRING(it.`notes`, 5), CHAR(10 USING utf8mb4), 1), NULL)) = 'OBJECT';
